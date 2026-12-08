import { Link } from 'react-router';

type PageStatusProps = { title: string; message: string; loading?: boolean };

export function PageStatus({ title, message, loading = false }: PageStatusProps) {
  return (
    <section className="section route-status" aria-labelledby="page-status-title">
      <div className="wrap">
        <div className="section-heading section-heading--center">
          <h1 id="page-status-title">{title}</h1>
          <p role={loading ? 'status' : undefined}>{message}</p>
          {!loading && <p><Link to="/" className="button button--solid">Back to home</Link></p>}
        </div>
      </div>
    </section>
  );
}
