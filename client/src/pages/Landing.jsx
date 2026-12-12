import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HeartPulse,
  Search,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { Button } from "../components/UI";
import { motion } from "framer-motion";

export default function Landing() {
  const { user } = useAuth();

  return (
    <div className="landing">
      <header className="public-nav">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <HeartPulse size={21} />
          </span>
          <span>HCI System</span>
        </Link>
        <nav aria-label="Landing navigation">
          <a href="#workflows">Workflows</a>
          <a href="#evidence">Evidence &amp; Safety</a>
          {user ? (
            <Link className="nav-register" to="/app">
              Open workspace
            </Link>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link className="nav-register" to="/register">
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="hero-section">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          >
            <span className="eyebrow">
              <ShieldCheck size={15} /> Evidence-aware medical knowledge
            </span>
            <h1>Explore disease and symptom knowledge with clinical clarity.</h1>
            <p>
              Navigate curated symptom-to-disease associations, side-by-side condition comparisons, and reviewed
              management references through one transparent educational platform.
            </p>
            <div className="hero-actions">
              <Link to={user ? "/app" : "/register"}>
                <Button>
                  {user ? "Go to workspace" : "Start exploring"} <ArrowRight size={17} />
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button variant="secondary">Sign in</Button>
                </Link>
              )}
            </div>
          </motion.div>

          <motion.div
            className="hero-visual"
            aria-label="Healthcare knowledge overview"
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: "easeOut" }}
          >
            <div className="research-panel">
              <div className="panel-head">
                <span>Curated knowledge pipeline</span>
                <span className="live-dot">Illustrative demo</span>
              </div>
              <div className="symptom-row">
                <span className="symptom-node">Published symptoms</span>
                <span className="connector" aria-hidden="true">
                  →
                </span>
                <span className="disease-node">Reviewed associations</span>
              </div>
              <div className="data-bars" aria-hidden="true">
                <span style={{ width: "86%" }} />
                <span style={{ width: "68%" }} />
                <span style={{ width: "52%" }} />
              </div>
              <div className="panel-foot">
                <ShieldCheck size={16} /> Sources, classifications, and review dates included
              </div>
            </div>
            </motion.div>
        </section>

        <section className="feature-strip" id="features" aria-label="Core capabilities">
          {[
            ["Map symptoms", Search, "Query exact published symptoms to view reviewed disease relationships."],
            ["Explore diseases", Stethoscope, "Inspect overviews, causes, risk factors, and reviewed management."],
            ["Compare conditions", ClipboardCheck, "Contrast 2–5 published diseases across shared and unique symptoms."],
            ["Generate PDF reports", FileText, "Download educational summaries and retain private expiring snapshots."],
          ].map(([title, Icon, text]) => (
            <article className="feature-item" key={title}>
              <Icon size={21} />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="workflow-section" id="workflows">
          <div className="section-intro">
            <span className="eyebrow">Core workflows</span>
            <h2>Structured exploration without diagnostic guesswork.</h2>
            <p>
              Every public record passes an editorial review workflow requiring cited medical references and review
              dates before appearing in search, mapping, or comparison tools.
            </p>
          </div>
          <div className="workflow-grid">
            <article className="workflow-card">
              <div className="workflow-icon">
                <Search size={20} />
              </div>
              <h3>Symptom-to-Disease Knowledge Mapping</h3>
              <p>
                Select published symptoms to see diseases linked by reviewed associations. Association scores measure
                the share of recognized submitted symptoms with a reviewed link—never a clinical probability or
                diagnosis.
              </p>
              <ul>
                <li>
                  <CheckCircle2 size={15} /> Exact canonical matching with explicit unknown-input reporting
                </li>
                <li>
                  <CheckCircle2 size={15} /> Distinguishing additional symptoms surfaced from published records
                </li>
              </ul>
            </article>

            <article className="workflow-card">
              <div className="workflow-icon">
                <ClipboardCheck size={20} />
              </div>
              <h3>Side-by-Side Disease Comparison</h3>
              <p>
                Compare between two and five published diseases to examine overlapping symptoms, distinguishing
                presentations, reviewed management guidance, and safety notes side by side.
              </p>
              <ul>
                <li>
                  <CheckCircle2 size={15} /> Shared vs. distinguishing symptom breakdown matrix
                </li>
                <li>
                  <CheckCircle2 size={15} /> Timestamped comparison PDFs with full source attribution
                </li>
              </ul>
            </article>
          </div>
        </section>

        <section className="trust-section" id="evidence">
          <div>
            <span className="eyebrow">Evidence &amp; safety</span>
            <h2>Every association includes source context and limitations.</h2>
            <p>
              Built for educational medical research and clinical knowledge navigation—never automated diagnosis or
              prescribing.
            </p>
          </div>
          <div className="trust-grid">
            <article>
              <ShieldCheck size={22} />
              <h3>Review-gated publishing</h3>
              <p>Draft and under-review diseases, symptoms, and associations never leak into public mapping or comparison.</p>
            </article>
            <article>
              <BookOpen size={22} />
              <h3>Source attribution</h3>
              <p>Published records and management guidance carry verifiable reference titles, URLs, and review dates.</p>
            </article>
            <article>
              <Activity size={22} />
              <h3>Non-diagnostic scope</h3>
              <p>Association scores express catalog overlap only and cannot confirm or rule out any medical condition.</p>
            </article>
          </div>
        </section>

        <section className="landing-disclaimer-wrap">
          <div className="medical-notice" role="note">
            <AlertTriangle size={20} />
            <div>
              <strong>Educational use &amp; medical safety disclaimer.</strong> The Healthcare Intelligence System does
              not provide medical advice, diagnosis, or treatment prescriptions. Always consult a qualified healthcare
              professional for personal health questions, and seek immediate emergency care for urgent or severe
              symptoms.
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="brand">
          <span className="brand-mark">
            <HeartPulse size={19} />
          </span>
          <span>HCI System</span>
        </div>
        <div className="footer-links">
          <a href="#workflows">Workflows</a>
          <a href="#evidence">Evidence</a>
          <Link to="/login">Sign in</Link>
          <Link to="/register">Register</Link>
        </div>
        <p>Educational medical knowledge platform. Not a diagnostic or prescribing service.</p>
      </footer>
    </div>
  );
}
