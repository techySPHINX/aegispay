import { NoHealthyGatewayError } from './errors';
import { CircuitBreaker } from './circuitBreaker';
import { GatewayRegistry } from './registry';
import { CreatePaymentRequest, GatewayRouteCandidate, RoutingStrategy } from './types';

export class GatewayRouter {
  private roundRobinIndex = 0;

  constructor(
    private readonly registry: GatewayRegistry,
    private readonly breakers: Map<string, CircuitBreaker>,
    private readonly strategy: RoutingStrategy,
    private readonly weights: Record<string, number>,
    private readonly priorities: string[],
    private readonly custom?: (gateways: GatewayRouteCandidate[], request: CreatePaymentRequest) => string | undefined
  ) {}

  async select(request: CreatePaymentRequest, excludedGatewayNames = new Set<string>()): Promise<string> {
    const candidates = await this.candidates();
    const available = candidates.filter(
      (candidate) => candidate.healthy && !candidate.circuitOpen && !excludedGatewayNames.has(candidate.name)
    );

    if (available.length === 0) {
      throw new NoHealthyGatewayError('No healthy gateway is available');
    }

    switch (this.strategy) {
      case RoutingStrategy.WEIGHTED:
        return this.weighted(available);
      case RoutingStrategy.PRIORITY:
        return this.priority(available);
      case RoutingStrategy.LATENCY_BASED:
        return this.lowestNumber(available, 'latencyMs');
      case RoutingStrategy.SUCCESS_RATE_BASED:
        return [...available].sort((a, b) => (b.successRate ?? 1) - (a.successRate ?? 1))[0].name;
      case RoutingStrategy.COST_BASED:
        return this.lowestNumber(available, 'cost');
      case RoutingStrategy.CUSTOM: {
        const selected = this.custom?.(available, request);
        if (selected && available.some((candidate) => candidate.name === selected)) {
          return selected;
        }
        return available[0].name;
      }
      case RoutingStrategy.ROUND_ROBIN:
      default:
        return this.roundRobin(available);
    }
  }

  private async candidates(): Promise<GatewayRouteCandidate[]> {
    const registrations = this.registry.list();
    const health = await Promise.all(
      registrations.map(async (registration) => {
        const gatewayHealth = await registration.adapter.healthCheck();
        const metrics = this.registry.metrics(registration.adapter.name);
        const breaker = this.breakers.get(registration.adapter.name);
        return {
          name: registration.adapter.name,
          healthy: gatewayHealth.healthy,
          circuitOpen: breaker?.canExecute() === false,
          weight: this.weights[registration.adapter.name] ?? registration.options.weight,
          priority: this.priorities.indexOf(registration.adapter.name) >= 0
            ? this.priorities.indexOf(registration.adapter.name) + 1
            : registration.options.priority,
          latencyMs: metrics.averageLatencyMs ?? gatewayHealth.latencyMs,
          successRate: metrics.successRate,
          cost: registration.options.cost,
        };
      })
    );

    return health;
  }

  private roundRobin(candidates: GatewayRouteCandidate[]): string {
    const selected = candidates[this.roundRobinIndex % candidates.length];
    this.roundRobinIndex += 1;
    return selected.name;
  }

  private weighted(candidates: GatewayRouteCandidate[]): string {
    const expanded = candidates.flatMap((candidate) =>
      Array.from({ length: Math.max(1, Math.floor(candidate.weight)) }, () => candidate.name)
    );
    const selected = expanded[this.roundRobinIndex % expanded.length];
    this.roundRobinIndex += 1;
    return selected;
  }

  private priority(candidates: GatewayRouteCandidate[]): string {
    return [...candidates].sort((a, b) => a.priority - b.priority)[0].name;
  }

  private lowestNumber(candidates: GatewayRouteCandidate[], key: 'latencyMs' | 'cost'): string {
    return [...candidates].sort((a, b) => (a[key] ?? Number.MAX_SAFE_INTEGER) - (b[key] ?? Number.MAX_SAFE_INTEGER))[0].name;
  }
}
