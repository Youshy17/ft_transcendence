import * as client from 'prom-client';

// Same name, labels and buckets as the Express services, because the Grafana dashboard and error-rate alert use them.
const duration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});

export function httpMetrics(req: any, res: any, next: () => void) {
  const stop = duration.startTimer();
  res.on('finish', () => {
    // the route pattern (/api/stats/players/:userId), never the URL: one series per id would flood Prometheus
    stop({ method: req.method, route: req.route?.path ?? 'unmatched', status_code: res.statusCode });
  });
  next();
}
