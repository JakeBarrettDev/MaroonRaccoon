import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import ClawdStage from "@/components/ClawdStage";
import { downloads, getDownload } from "@/data/downloads";

// One page per entry in src/data/downloads.js, built ahead of time.
export function generateStaticParams() {
  return downloads.map((d) => ({ slug: d.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const d = getDownload(slug);
  if (!d) return {};
  return {
    title: d.title,
    description: d.summary,
    alternates: { canonical: `/downloads/${d.slug}` },
  };
}

function Code({ children }) {
  return (
    <pre className="download-code">
      <code>{children}</code>
    </pre>
  );
}

export default async function DownloadDetailPage({ params }) {
  const { slug } = await params;
  const d = getDownload(slug);
  if (!d) notFound();

  return (
    <main className="download-page">
      <Link href="/downloads" className="download-back">← All downloads</Link>

      <header className="download-header">
        <span className="download-status">{d.status}</span>
        <h1>{d.title}</h1>
        <p className="download-lead">{d.summary}</p>
        {d.intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p className="download-meta">
          Version {d.version} · {d.released} · {d.platforms} · {d.price} · {d.license}
        </p>
        <p className="download-disclaimer">{d.disclaimer}</p>

        <div className="download-buttons">
          {d.files.map((f) => (
            <div key={f.file} className="download-file">
              {/* A plain <a download>: these are static files, not pages. */}
              <a href={f.file} download className="cta-button">
                {f.label}
              </a>
              <div className="download-file-info">
                {f.note && <>{f.note} · </>}
                {f.name} · {f.size}
              </div>
              <div className="download-sha">SHA-256: {f.sha256}</div>
            </div>
          ))}
        </div>
        {d.filesNote && <p className="download-small">{d.filesNote}</p>}
      </header>

      {d.screenshots?.length > 0 && (
        <section className="download-shots">
          {d.feature?.animated && (
            <figure className="download-shot">
              <ClawdStage showLabel={false} />
              <figcaption>Clawd, drawn live by the app's own code. Click him for a pat.</figcaption>
            </figure>
          )}
          {d.screenshots.map((s) => (
            <figure key={s.src} className={s.wide ? "download-shot download-shot-wide" : "download-shot"}>
              <Image
                src={s.src}
                alt={s.alt}
                width={s.width}
                height={s.height}
                unoptimized={Boolean(s.pixelated)}
                className={s.pixelated ? "pixelated" : undefined}
              />
              <figcaption>{s.caption}</figcaption>
            </figure>
          ))}
        </section>
      )}

      <section className="download-section">
        <h2>What you get</h2>
        <ul>
          {d.whatYouGet.map((w) => (
            <li key={w.name}>
              <strong>{w.name}:</strong> {w.text}
            </li>
          ))}
        </ul>
      </section>

      <section className="download-section">
        <h2>What you need</h2>
        <ul>
          {d.requirements.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      <section className="download-section">
        <h2>Set it up</h2>
        <ol className="download-steps">
          {d.setup.map((s) => (
            <li key={s.title}>
              <strong>{s.title}</strong>
              {s.text && <p>{s.text}</p>}
              {s.lines && (
                <ul>
                  {s.lines.map((l) => (
                    <li key={l.name}>
                      <strong>{l.name}:</strong> {l.text}
                    </li>
                  ))}
                </ul>
              )}
              {s.code && <Code>{s.code}</Code>}
              {s.after && <p>{s.after}</p>}
            </li>
          ))}
        </ol>
        <p>{d.setupNote}</p>
        {d.setupNoteCode && <Code>{d.setupNoteCode}</Code>}

        {d.optional.map((o) => (
          <div key={o.title} className="download-optional">
            <h3>{o.title}</h3>
            <Code>{o.code}</Code>
            <p>{o.after}</p>
            {o.points && (
              <ul>
                {o.points.map((pt) => (
                  <li key={pt.text}>
                    {pt.name && <strong>{pt.name}: </strong>}
                    {pt.text}
                  </li>
                ))}
              </ul>
            )}
            {o.warning && (
              <p>
                <strong>{o.warning}</strong>
              </p>
            )}
          </div>
        ))}
        <p>{d.optionalNote}</p>
      </section>

      <section className="download-section download-records card">
        <h2>What it records, and where</h2>
        <p>
          <strong>{d.records.lead}</strong>
        </p>
        {d.records.groups.map((g) => (
          <div key={g.heading}>
            <p>
              <strong>{g.heading}</strong>
            </p>
            <ul>
              {g.items.map((r) => (
                <li key={r.name || r.text}>
                  {r.name && (
                    <>
                      <code className="download-filename">{r.name}</code>:{" "}
                    </>
                  )}
                  {r.text}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {d.records.after.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>

      <section className="download-section">
        <h2>What it adds to a session</h2>
        {d.addsToSession.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>

      <section className="download-section">
        <h2>What is not done</h2>
        <ul>
          {d.notDone.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p>
          If something breaks, <Link href="/contact">tell me</Link>.
        </p>
      </section>

      {d.update && (
        <section className="download-section">
          <h2>Update it</h2>
          <p>{d.update.lead}</p>
          <p>{d.update.before}</p>
          <Code>{d.update.code}</Code>
          {d.update.after.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      )}

      <section className="download-section">
        <h2>Remove it</h2>
        <Code>{d.remove.code}</Code>
        <p>{d.remove.after}</p>
      </section>

      <p className="download-disclaimer">{d.disclaimer}</p>
    </main>
  );
}
