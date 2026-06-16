import { GatewayNotFoundError } from './errors';
import { PaymentGatewayAdapter } from './gateway';

export interface GatewayRegistrationOptions {
  weight?: number;
  priority?: number;
  cost?: number;
}

export interface RegisteredGateway {
  adapter: PaymentGatewayAdapter;
  options: Required<GatewayRegistrationOptions>;
  requests: number;
  successes: number;
  failures: number;
  latencySamples: number[];
}

export class GatewayRegistry {
  private readonly gateways = new Map<string, RegisteredGateway>();

  register(name: string, adapter: PaymentGatewayAdapter, options: GatewayRegistrationOptions = {}): void {
    if (adapter.name !== name) {
      Object.defineProperty(adapter, 'name', { value: name });
    }
    this.gateways.set(name, {
      adapter,
      options: {
        weight: options.weight ?? 1,
        priority: options.priority ?? this.gateways.size + 1,
        cost: options.cost ?? 1,
      },
      requests: 0,
      successes: 0,
      failures: 0,
      latencySamples: [],
    });
  }

  get(name: string): PaymentGatewayAdapter {
    const registration = this.gateways.get(name);
    if (!registration) {
      throw new GatewayNotFoundError(`Gateway ${name} is not registered`);
    }
    return registration.adapter;
  }

  list(): RegisteredGateway[] {
    return Array.from(this.gateways.values());
  }

  names(): string[] {
    return Array.from(this.gateways.keys());
  }

  record(name: string, success: boolean, latencyMs: number): void {
    const gateway = this.gateways.get(name);
    if (!gateway) {
      return;
    }

    gateway.requests += 1;
    if (success) {
      gateway.successes += 1;
    } else {
      gateway.failures += 1;
    }
    gateway.latencySamples.push(latencyMs);
    if (gateway.latencySamples.length > 50) {
      gateway.latencySamples.shift();
    }
  }

  metrics(name: string): { successRate: number; averageLatencyMs?: number; requests: number } {
    const gateway = this.gateways.get(name);
    if (!gateway) {
      return { successRate: 0, requests: 0 };
    }

    const averageLatencyMs =
      gateway.latencySamples.length === 0
        ? undefined
        : gateway.latencySamples.reduce((sum, value) => sum + value, 0) / gateway.latencySamples.length;

    return {
      successRate: gateway.requests === 0 ? 1 : gateway.successes / gateway.requests,
      averageLatencyMs,
      requests: gateway.requests,
    };
  }
}
