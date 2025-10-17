import { EventEmitter } from 'events';
import logger from '../../utils/logger';

class EventHub extends EventEmitter {
  private componentListeners: Map<string, Map<string, Set<(...args: any[]) => void>>> = new Map();

  constructor() {
    super();
    this.setMaxListeners(100);
  }

  registerComponent(componentId: string) {
    if (!this.componentListeners.has(componentId)) {
      this.componentListeners.set(componentId, new Map());
    }
    logger.debug('EventHub component registered', { componentId });
  }

  on(event: string, listener: (...args: any[]) => void): this {
    logger.debug('EventHub adding listener', { event });
    super.on(event, listener);
    return this;
  }

  addComponentListener(componentId: string, event: string, listener: (...args: any[]) => void) {
    this.registerComponent(componentId);
    const eventMap = this.componentListeners.get(componentId)!;
    if (!eventMap.has(event)) {
      eventMap.set(event, new Set());
    }
    eventMap.get(event)!.add(listener);
    this.on(event, listener);
  }

  emit(event: string, ...args: any[]): boolean {
    try {
      if (event === 'client_msgContentChange') {
        logger.debug('EventHub emitting client_msgContentChange', { count: args[0]?.chatsContent?.length || 0 });
      }
      const result = super.emit(event, ...args);
      return result;
    } catch (error) {
      logger.error(`EventHub emit error for event '${event}':`, error);
      return false;
    }
  }

  offComponentEvents(componentId: string) {
    logger.debug('EventHub cleaning up component listeners', { componentId });
    const events = this.componentListeners.get(componentId);
    if (!events) return;

    events.forEach((listeners, eventName) => {
      listeners.forEach(listener => {
        this.removeListener(eventName, listener);
      });
    });

    this.componentListeners.delete(componentId);
  }
}

export const eventHub = new EventHub();
export default eventHub;
