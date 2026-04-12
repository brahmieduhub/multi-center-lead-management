"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function HomePage() {
  const [dbEnvInfo, setDbEnvInfo] = useState<any>(null);

  useEffect(() => {
    fetch('/api/debug/db-env')
      .then(r => r.json())
      .then(data => {
        console.log('DB Environment Info:', data);
        setDbEnvInfo(data);
      })
      .catch(err => console.error('Failed to fetch DB env info:', err));
  }, []);

  return (
    <div className="portal-page">
      {dbEnvInfo && (
        <div style={{ 
          position: 'fixed', 
          top: 10, 
          right: 10, 
          background: '#000', 
          color: '#0f0', 
          padding: '10px', 
          fontSize: '11px',
          maxWidth: '400px',
          maxHeight: '80vh',
          overflow: 'auto',
          zIndex: 9999,
          fontFamily: 'monospace',
          border: '2px solid #0f0'
        }}>
          <strong>🔍 DB ENV DEBUG</strong>
          <pre style={{ margin: '5px 0', fontSize: '10px' }}>
            {JSON.stringify(dbEnvInfo, null, 2)}
          </pre>
        </div>
      )}
      <header className="portal-topbar">
        <div className="portal-logo">
          <img
            className="portal-mark"
            src="/images/logo.png"
            alt="Brahmi EduHUB Services"
          />
          <div>
            <div className="portal-title">BRAHMI</div>
            <div className="portal-subtitle">EduHUB Services</div>
          </div>
        </div>
        <nav className="portal-topnav">
          <Link href="#home">Home</Link>
          <Link href="#about">About Us</Link>
          <Link href="#programs">Programs</Link>
          <Link href="#contact">Contact</Link>
          <Link className="portal-login" href="/leads">
            Leads Login
          </Link>
        </nav>
      </header>

      <main className="portal-main" id="home">


        <section id="programs" className="portal-programs">
          <div className="portal-program-card">
            <div className="portal-card-overlay">
              <h3>IIT JEE & NEET Training</h3>
              <p>In collaboration with Nano Education</p>
            </div>
          </div>
          <div className="portal-program-card portal-program-card--robotics">
            <div className="portal-card-overlay">
              <h3>Robotics Education</h3>
              <p>Powered by Mechatron Robotics</p>
            </div>
          </div>
          <div className="portal-program-card portal-program-card--culture">
            <div className="portal-card-overlay">
              <h3>Brahmi Kuteram</h3>
              <p>Dance, Kalaripattu & Tanjore Paintings</p>
            </div>
          </div>
        </section>

        <section className="portal-feature-grid">
          <div className="portal-feature-card">
            <h4>Academic Excellence</h4>
            <p>
              Competitive exam coaching, academic support, and personalized
              mentoring.
            </p>
            <button className="portal-cta">Learn More</button>
          </div>
          <div className="portal-feature-card">
            <h4>Innovation & Technology</h4>
            <p>
              STEM labs, robotics workshops, and innovation bootcamps for
              students.
            </p>
            <button className="portal-cta">Explore Robotics</button>
          </div>
          <div className="portal-feature-card">
            <h4>Art & Culture</h4>
            <p>
              Music, dance, and creative programs to enrich cultural learning.
            </p>
            <button className="portal-cta light">Discover Arts</button>
          </div>
        </section>

        <section id="about" className="portal-testimonials">
          <h3>Testimonials</h3>
          <p>
            “Brahmi EduHUB has transformed our learning ecosystem. The programs
            are structured, engaging, and results-driven.”
          </p>
          <a href="#contact">Read more stories</a>
        </section>
      </main>

      <footer id="contact" className="portal-footer">
        <div>
          <h4>Quick Links</h4>
          <p>Home</p>
          <p>About</p>
          <p>Programs</p>
        </div>
        <div>
          <h4>Contact Us</h4>
          <p>Address: 7007</p>
          <p>Email: info@brahmieduhub.in</p>
        </div>
        <div>
          <h4>Connect With Us</h4>
          <div className="portal-socials">
            <span>Fb</span>
            <span>In</span>
            <span>Tw</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
