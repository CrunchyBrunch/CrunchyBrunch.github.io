import type { Metadata } from "next";
import Image from "next/image";
import type { Project, ProjectFigure } from "../data/projects";
import { projects } from "../data/projects";
import { withBasePath } from "../data/site";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { ProjectMark } from "./project-mark";
import "./product-study.css";

export function getProjectMetadata(project: Project): Metadata {
  const title = `${project.name} | Brooks Estadt`;

  return {
    title,
    description: project.summary,
    openGraph: {
      title,
      description: project.summary,
      images: [],
    },
    twitter: {
      title,
      description: project.summary,
      images: [],
    },
  };
}

function CaseFigure({ figure }: { readonly figure: ProjectFigure }) {
  return (
    <figure className={figure.width < figure.height ? "case-figure-portrait" : undefined}>
      <Image src={withBasePath(figure.src)} alt={figure.alt} width={figure.width} height={figure.height} unoptimized />
      <figcaption>
        {figure.caption}
        {figure.width > figure.height && (
          <> <a href={withBasePath(figure.src)} target="_blank" rel="noreferrer" aria-label={`Full-size image: ${figure.alt}`}>Full-size image<span aria-hidden="true"> ↗</span></a></>
        )}
      </figcaption>
    </figure>
  );
}

export function ProjectDetail({ project }: { readonly project: Project }) {
  const currentIndex = projects.findIndex((candidate) => candidate.slug === project.slug);
  const nextProject = projects[(currentIndex + 1) % projects.length];
  const figures = project.figures ?? [];
  const pairedFigures = figures.length === 2 && figures.every(({ width, height }) => width < height);
  const editorial = project.editorial;
  const specs = (
    <aside className="case-spec" aria-label="Project details">
      <div><span>Status</span><strong>{project.status}</strong></div>
      <div><span>Category</span><strong>{project.group}</strong></div>
    </aside>
  );

  return (
    <>
      <SiteHeader />
      <main id="content" tabIndex={-1} className={editorial ? `product-study study-${project.slug}` : undefined}>
      <section className="case-hero">
        <div className="case-breadcrumb"><a href={withBasePath("/#work")}>Selected work</a><span>/</span><span>{project.shortName}</span></div>
        <div className="case-hero-grid">
          <div>
            <p className="eyebrow">{project.type}</p>
            <h1 className={project.brandMark ? "project-brand-title" : undefined}>
              {project.brandMark && <ProjectMark src={project.brandMark} />}
              {project.name}
            </h1>
            {project.tagline && <p className="case-tagline">{project.tagline}</p>}
            <p className="case-lede">{project.summary}</p>
            {project.links.length > 0 && (
              <div className="hero-actions">
                {project.links.map((link, index) => (
                  <a className={`button ${index === 0 ? "button-primary" : "button-secondary"}`} href={link.href} target="_blank" rel="noreferrer" key={link.href}>
                    {link.label} ↗
                  </a>
                ))}
              </div>
            )}
            {editorial && specs}
          </div>
          {editorial ? (
            <a className="product-plate" href={withBasePath(editorial.screenshot.src)}
              aria-label={`View full screenshot: ${editorial.screenshot.alt}`} aria-describedby="editorial-caption">
              <figure>
                <div className="plate-field">
                  <Image className="still" src={withBasePath(editorial.still)} width={887} height={887} alt="" loading="eager" unoptimized />
                  <Image className="excerpt" src={withBasePath(editorial.detail.src)} width={editorial.detail.width}
                    height={editorial.detail.height} alt="" loading="eager" unoptimized />
                </div>
                <figcaption id="editorial-caption">{editorial.screenshot.caption} <span aria-hidden="true">↗</span></figcaption>
              </figure>
            </a>
          ) : specs}
        </div>
      </section>

      {project.leadFigure && (
        <section className="lead-figure" aria-label="Interface example">
          <CaseFigure figure={project.leadFigure} />
        </section>
      )}

      <section className="case-layout">
        <aside className="case-sidebar">
          <nav aria-label="In this case study">
            <h2 className="section-number">In this project</h2>
            <ul className="case-contents">{project.sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}<li><a href="#technical-notes">Technical notes & scope</a></li></ul>
          </nav>
        </aside>
        <div className="case-main">
          <div className="case-introduction"><p className="case-intro">{project.introduction}</p></div>
          {figures.length > 0 && (
            <div className={pairedFigures ? "case-figures case-figures-paired" : "case-figures"}>
              {figures.map((figure) => <CaseFigure figure={figure} key={figure.src} />)}
            </div>
          )}
          {project.sections.map((section, index) => (
            <section className={section.figure && !section.figure.wide ? "case-section illustrated-features" : "case-section"} aria-labelledby={section.id} key={section.id}>
              <p className="section-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</p>
              <h2 id={section.id}>{section.title}</h2>
              {section.paragraphs?.map((paragraph) => <p className="case-copy" key={paragraph}>{paragraph}</p>)}
              {section.metrics && (
                <ul className="metric-list">
                  {section.metrics.map((metric) => (
                    <li key={metric.label}>
                      <p className="metric-value">{metric.value}</p>
                      <p className="metric-label">{metric.label}</p>
                      <p className="metric-scope">{metric.scope}</p>
                    </li>
                  ))}
                </ul>
              )}
              {section.note && <p className="metric-note">{section.note}</p>}
              {section.items && (
                <ul className="feature-list">
                  {section.items.map((item) => <li key={item}><p>{item}</p></li>)}
                </ul>
              )}
              {section.figure && <div className="case-figures"><CaseFigure figure={section.figure} /></div>}
            </section>
          ))}
          <section className="case-section technical-notes" aria-labelledby="technical-notes">
            <h2 id="technical-notes">Technical notes & scope</h2>
            <ul>{project.technicalNotes.map((note) => <li key={note}>{note}</li>)}</ul>
            <h3 className="section-number tools-heading">Tools & formats</h3>
            <ul className="tag-list">{project.technologies.map((technology) => <li key={technology}>{technology}</li>)}</ul>
          </section>
        </div>
      </section>

      <a className="next-project" href={withBasePath(`/projects/${nextProject.slug}/`)}>
        <span>Next case study</span>
        <strong>{nextProject.name} →</strong>
      </a>
      </main>
      <SiteFooter />
    </>
  );
}
