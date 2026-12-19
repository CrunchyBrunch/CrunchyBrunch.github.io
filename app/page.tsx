import Image from "next/image";
import { ProjectCard } from "../components/project-card";
import { Reveal } from "../components/reveal";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { FrameLab } from "../components/frame-lab";
import { MismatchHunt } from "../components/mismatch-hunt";
import { engineeringProjects, personalProjects } from "../data/projects";
import { siteConfig, withBasePath } from "../data/site";

export default function Home() {
  return (
    <>
      <SiteHeader root />
      <main id="content" tabIndex={-1}>
        <section className="hero hero-annex" aria-labelledby="hero-title">
          <div className="hero-intro">
            <div className="hero-copy">
              <p className="hero-identity">
                <Image className="hero-avatar" src={withBasePath("/brooks-estadt-avatar.webp")} alt="" width={112} height={112} unoptimized />
                <span className="hero-identity-text">Brooks Estadt <span aria-hidden="true">/</span> Penn State <span aria-hidden="true">/</span> Structures</span>
              </p>
              <h1 id="hero-title">Structural engineering student.<br /><span>I build tools that check the work.</span></h1>
            </div>
            <div className="hero-aside">
              <p className="hero-lede">I&apos;m Brooks Estadt, an architectural engineering student at Penn State focused on structures. I build software that takes repetitive work out of engineering and leaves the decisions with the engineer.</p>
              <div className="hero-actions" aria-label="Primary actions">
                <a className="button button-primary" href={withBasePath("/#check")}>Find the mistake <span aria-hidden="true">↓</span></a>
                <a className="text-link" href={withBasePath(siteConfig.resumePath)} target="_blank" rel="noreferrer">Résumé <span aria-hidden="true">↗</span></a>
              </div>
              <p className="hero-availability">
                <span>Incoming Structural Engineering Intern at Walter P Moore (WPM), NYC office <strong>Summer 2027</strong></span>
                <span>Expected graduation May 2029</span>
              </p>
            </div>
          </div>
          <FrameLab />
        </section>

        <section className="section-shell hunt-section" id="check" aria-labelledby="check-title">
          <Reveal className="section-heading">
            <h2 id="check-title">Find the mistake</h2>
            <p>Every beam is drawn twice: as a label on the plan and as a row in the schedule. On this plan, one of them doesn&apos;t match.</p>
          </Reveal>
          <MismatchHunt />
        </section>

        <section className="section-shell work-section" id="work" aria-labelledby="work-title">
          <Reveal className="section-heading">
            <h2 id="work-title">Engineering tools</h2>
            <p>Tools I&apos;ve built for structural engineering workflows.</p>
          </Reveal>
          <div className="project-list">
            {engineeringProjects.map((project, index) => (
              <ProjectCard project={project} index={index} key={project.slug} />
            ))}
          </div>
          <Reveal className="engineering-statement">
            <p className="eyebrow">A working principle</p>
            <p className="statement">Software should help the engineer,<br className="desktop-break" /> not pretend to be one.</p>
            <p className="statement-note">I&apos;m all for automating repetitive work, as long as the assumptions stay visible and the important decisions stay with the engineer.</p>
          </Reveal>
        </section>

        <section className="section-shell experience-section" id="experience" aria-labelledby="experience-title">
          <Reveal className="section-heading"><h2 id="experience-title">Experience & education</h2></Reveal>
          <div className="timeline">
            <article>
              <div><h3>Structural Engineering Intern</h3><p className="timeline-org">Greenman-Pedersen, Inc. (GPI)</p></div>
              <p className="timeline-copy">I supported structural design and analysis, surveyed existing conditions, and helped turn field information into CAD drawings and Revit models.</p>
              <p className="timeline-date">Summer 2026</p>
            </article>
            <article>
              <div><h3>Research Intern</h3><p className="timeline-org">NASA Undergraduate Research Internship Program (URIP) · Penn State</p></div>
              <p className="timeline-copy">I mapped flood susceptibility in Montpelier, Vermont, using elevation, soil, land cover, hydrology and rainfall data in ArcGIS Pro, then presented preliminary findings at the 2025 URIP symposium.</p>
              <p className="timeline-date">Oct. 2024–Dec. 2025</p>
            </article>
            <article>
              <div><h3>B.A.E. in Architectural Engineering</h3><p className="timeline-org">Pennsylvania State University, University Park</p></div>
              <p className="timeline-copy">Structural Option, with an intended integrated M.A.E.<br />GPA: 3.85 / 4.00<br />Interested in building design, analysis, investigation, and eventually project management.</p>
              <p className="timeline-date">Expected May 2029</p>
            </article>
          </div>
        </section>

        <section className="section-shell personal-section" id="personal-software" aria-labelledby="personal-title">
          <Reveal className="section-heading">
            <h2 id="personal-title">Personal software</h2>
            <p>Two projects that started with my closet and the dining hall.</p>
          </Reveal>
          <div className="project-list">
            {personalProjects.map((project, index) => <ProjectCard project={project} index={index + engineeringProjects.length} key={project.slug} />)}
          </div>
        </section>

        <section className="contact-section" id="contact" aria-labelledby="contact-title">
          <div className="contact-inner">
            <div><p className="eyebrow">Contact</p><h2 id="contact-title">Get in touch</h2><p>Questions about my work? Feel free to reach out.</p></div>
            <div className="contact-links">
              <a className="contact-email" href={`mailto:${siteConfig.email}`}>{siteConfig.email} <span aria-hidden="true">↗</span></a>
              <div className="social-links">
                <a href={siteConfig.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn <span aria-hidden="true">↗</span></a>
                <a href={siteConfig.githubUrl} target="_blank" rel="noreferrer">GitHub <span aria-hidden="true">↗</span></a>
                <a href={withBasePath(siteConfig.resumePath)} target="_blank" rel="noreferrer">Résumé <span aria-hidden="true">↗</span></a>
              </div>
              <a className="school-email" href={`mailto:${siteConfig.schoolEmail}`}>Penn State: {siteConfig.schoolEmail}</a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
