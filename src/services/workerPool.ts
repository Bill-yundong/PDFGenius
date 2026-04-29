import { v4 as uuidv4 } from 'uuid'
import type {
  WorkerMessage,
  WorkerMessageType,
  WorkerPoolConfig
} from '@/types/index'

const DEFAULT_CONFIG: WorkerPoolConfig = {
  maxWorkers: 4,
  maxTasksPerWorker: 10,
  taskTimeout: 30000
}

type TaskCallback<T = unknown> = (result?: T, error?: Error) => void

class WorkerInstance {
  private worker: Worker | null = null
  private taskId: string | null = null
  private taskCallbacks: Map<string, TaskCallback> = new Map()
  private pendingTasks: Array<{ taskId: string; type: WorkerMessageType; payload: unknown }> = []
  private isRunning = false
  private maxTasks: number

  constructor(workerScript: string | URL, maxTasks = 10) {
    this.maxTasks = maxTasks
    this.initWorker(workerScript)
  }

  private initWorker(workerScript: string | URL): void {
    this.worker = new Worker(workerScript, { type: 'module' })
    
    this.worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      this.handleMessage(event.data)
    }

    this.worker.onerror = (error) => {
      console.error('Worker error:', error)
      if (this.taskId) {
        const callback = this.taskCallbacks.get(this.taskId)
        callback?.(undefined, new Error(`Worker error: ${error.message}`))
        this.taskCallbacks.delete(this.taskId)
      }
      this.isRunning = false
      this.taskId = null
      this.processNextTask()
    }
  }

  private handleMessage(message: WorkerMessage): void {
    const { type, taskId, payload } = message

    if (taskId) {
      const callback = this.taskCallbacks.get(taskId)
      
      switch (type) {
        case 'RENDER_PAGE_COMPLETE':
        case 'LOAD_DOCUMENT_COMPLETE':
        case 'GET_PAGE_INFO_COMPLETE':
        case 'ENCRYPT_DATA_COMPLETE':
        case 'DECRYPT_DATA_COMPLETE':
        case 'SIGN_DATA_COMPLETE':
        case 'VERIFY_SIGNATURE_COMPLETE':
          callback?.(payload)
          this.taskCallbacks.delete(taskId)
          if (this.taskId === taskId) {
            this.isRunning = false
            this.taskId = null
            this.processNextTask()
          }
          break

        case 'RENDER_PAGE_ERROR':
        case 'LOAD_DOCUMENT_ERROR':
          callback?.(undefined, new Error(payload as string))
          this.taskCallbacks.delete(taskId)
          if (this.taskId === taskId) {
            this.isRunning = false
            this.taskId = null
            this.processNextTask()
          }
          break

        default:
          break
      }
    }
  }

  submitTask<T>(type: WorkerMessageType, payload: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      const taskId = uuidv4()
      
      this.taskCallbacks.set(taskId, (result, error) => {
        if (error) {
          reject(error)
        } else {
          resolve(result as T)
        }
      })

      if (!this.isRunning && this.worker) {
        this.isRunning = true
        this.taskId = taskId
        this.worker.postMessage({ type, taskId, payload })
      } else if (this.pendingTasks.length < this.maxTasks) {
        this.pendingTasks.push({ taskId, type, payload })
      } else {
        this.taskCallbacks.delete(taskId)
        reject(new Error('Worker task queue is full'))
      }
    })
  }

  private processNextTask(): void {
    if (this.isRunning || !this.worker) return

    const nextTask = this.pendingTasks.shift()
    if (nextTask) {
      this.isRunning = true
      this.taskId = nextTask.taskId
      this.worker.postMessage({
        type: nextTask.type,
        taskId: nextTask.taskId,
        payload: nextTask.payload
      })
    }
  }

  cancelTask(taskId: string): void {
    const callback = this.taskCallbacks.get(taskId)
    if (callback) {
      callback(undefined, new Error('Task cancelled'))
      this.taskCallbacks.delete(taskId)
    }

    const index = this.pendingTasks.findIndex(t => t.taskId === taskId)
    if (index !== -1) {
      this.pendingTasks.splice(index, 1)
    }

    if (this.taskId === taskId && this.worker) {
      this.worker.postMessage({ type: 'CANCEL_RENDER', taskId })
    }
  }

  getTaskCount(): number {
    return this.taskCallbacks.size
  }

  isIdle(): boolean {
    return !this.isRunning && this.pendingTasks.length === 0
  }

  terminate(): void {
    this.worker?.terminate()
    this.worker = null
    this.taskCallbacks.forEach(callback => {
      callback(undefined, new Error('Worker terminated'))
    })
    this.taskCallbacks.clear()
    this.pendingTasks = []
    this.isRunning = false
    this.taskId = null
  }
}

class WorkerPool {
  private workers: WorkerInstance[] = []
  private config: WorkerPoolConfig
  private taskQueue: Array<{
    id: string
    type: WorkerMessageType
    payload: unknown
    resolve: (value: unknown) => void
    reject: (reason: Error) => void
    priority: number
    createdAt: number
    timeout?: NodeJS.Timeout
  }> = []
  private taskMap: Map<string, WorkerInstance> = new Map()
  private workerScript: string | URL

  constructor(workerScript: string | URL, config: Partial<WorkerPoolConfig> = {}) {
    this.workerScript = workerScript
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.init()
  }

  private init(): void {
    for (let i = 0; i < this.config.maxWorkers; i++) {
      this.workers.push(new WorkerInstance(this.workerScript, this.config.maxTasksPerWorker))
    }
  }

  private getIdleWorker(): WorkerInstance | undefined {
    return this.workers.find(w => w.isIdle())
  }

  submitTask<T>(
    type: WorkerMessageType,
    payload: unknown,
    priority = 0
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const taskId = uuidv4()
      
      let timeoutHandle: NodeJS.Timeout | undefined

      if (this.config.taskTimeout > 0) {
        timeoutHandle = setTimeout(() => {
          this.cancelTask(taskId)
          reject(new Error(`Task timed out after ${this.config.taskTimeout}ms`))
        }, this.config.taskTimeout)
      }

      const baseTask = {
        id: taskId,
        type,
        payload,
        resolve: resolve as (value: unknown) => void,
        reject: reject as (reason: Error) => void,
        priority,
        createdAt: Date.now()
      }

      const task = timeoutHandle 
        ? { ...baseTask, timeout: timeoutHandle }
        : baseTask

      const idleWorker = this.getIdleWorker()
      if (idleWorker) {
        this.executeTask(idleWorker, task)
      } else {
        this.enqueueTask(task)
      }
    })
  }

  private enqueueTask(task: typeof this.taskQueue[0]): void {
    const index = this.taskQueue.findIndex(t => t.priority < task.priority)
    if (index === -1) {
      this.taskQueue.push(task)
    } else {
      this.taskQueue.splice(index, 0, task)
    }
  }

  private async executeTask(worker: WorkerInstance, task: typeof this.taskQueue[0]): Promise<void> {
    try {
      this.taskMap.set(task.id, worker)
      const result = await worker.submitTask(task.type, task.payload)
      
      if (task.timeout) {
        clearTimeout(task.timeout)
      }
      
      this.taskMap.delete(task.id)
      task.resolve(result)
      
      this.processQueue()
    } catch (error) {
      if (task.timeout) {
        clearTimeout(task.timeout)
      }
      
      this.taskMap.delete(task.id)
      task.reject(error as Error)
      
      this.processQueue()
    }
  }

  private processQueue(): void {
    if (this.taskQueue.length === 0) return

    const idleWorker = this.getIdleWorker()
    if (idleWorker) {
      const task = this.taskQueue.shift()
      if (task) {
        this.executeTask(idleWorker, task)
      }
    }
  }

  cancelTask(taskId: string): void {
    const worker = this.taskMap.get(taskId)
    if (worker) {
      worker.cancelTask(taskId)
      this.taskMap.delete(taskId)
    }

    const queueIndex = this.taskQueue.findIndex(t => t.id === taskId)
    if (queueIndex !== -1) {
      const task = this.taskQueue[queueIndex]
      if (task?.timeout) {
        clearTimeout(task.timeout)
      }
      this.taskQueue.splice(queueIndex, 1)
    }
  }

  getStats(): {
    totalWorkers: number
    idleWorkers: number
    busyWorkers: number
    queuedTasks: number
    activeTasks: number
  } {
    return {
      totalWorkers: this.workers.length,
      idleWorkers: this.workers.filter(w => w.isIdle()).length,
      busyWorkers: this.workers.filter(w => !w.isIdle()).length,
      queuedTasks: this.taskQueue.length,
      activeTasks: this.taskMap.size
    }
  }

  terminate(): void {
    this.workers.forEach(worker => worker.terminate())
    this.workers = []
    
    this.taskQueue.forEach(task => {
      if (task.timeout) {
        clearTimeout(task.timeout)
      }
      task.reject(new Error('Worker pool terminated'))
    })
    this.taskQueue = []
    this.taskMap.clear()
  }

  scale(newWorkerCount: number): void {
    if (newWorkerCount < 1 || newWorkerCount > 8) {
      throw new Error('Worker count must be between 1 and 8')
    }

    while (this.workers.length > newWorkerCount) {
      const worker = this.workers.pop()
      worker?.terminate()
    }

    while (this.workers.length < newWorkerCount) {
      this.workers.push(new WorkerInstance(this.workerScript, this.config.maxTasksPerWorker))
    }
  }
}

export { WorkerPool, WorkerInstance }
