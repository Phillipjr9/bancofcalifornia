import { useEffect, useRef, useState, type CSSProperties } from "react";
import { HERO_VIDEO } from "../data";

const HERO_POSTER =
  "https://images.pexels.com/photos/9700087/aerial-aerial-photography-aerial-view-bay-9700087.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1080&w=1920";

export function Hero() {
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    const playPromise = v.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        /* Autoplay may be deferred until interaction */
      });
    }
  }, []);

  return (
    <section className="relative flex min-h-[580px] w-full items-end overflow-hidden bg-[#001b2c] md:min-h-[720px] lg:min-h-[820px]">
      {/* Background Video + Instant Poster Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Instant high-res coastal backdrop so there is zero blank delay while the MP4 buffers */}
        <div
          className="absolute inset-0 h-full w-full bg-cover bg-center"
          style={{ backgroundImage: `url('${HERO_POSTER}')` }}
          aria-hidden
        />

        {!videoError && (
          <video
            ref={videoRef}
            src={HERO_VIDEO}
            poster={HERO_POSTER}
            preload="auto"
            autoPlay
            muted
            loop
            playsInline
            onLoadedData={() => setVideoReady(true)}
            onCanPlay={() => {
              setVideoReady(true);
              videoRef.current?.play().catch(() => {});
            }}
            onError={() => setVideoError(true)}
            className={`absolute left-1/2 top-1/2 h-auto min-h-full w-auto min-w-full -translate-x-1/2 -translate-y-1/2 object-cover transition-opacity duration-500 ${
              videoReady ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {/* Ambient Dark Gradient for Legibility */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#001b2c]/85 via-[#001b2c]/35 to-black/20" />
      </div>

      {/* Hero Content Container with Kinetic Line-Mask Reveal */}
      <div className="relative z-10 mx-auto w-full max-w-[1320px] px-6 pb-16 pt-32 sm:px-8 md:pb-24">
        <div className="max-w-4xl text-left">
          {/* Main H1 - 110px Black Uppercase with Staggered Mask Reveal */}
          <h1
            className="h1-110px-black text-white"
            style={{
              textShadow: "0 0.5rem 2rem rgba(0,0,0,0.85)",
              fontSize: "clamp(3.5rem, 8.5vw, 6.875rem)",
            }}
          >
            <span className="mask-line block">
              <span style={{ "--d": "80ms" } as CSSProperties}>BANC</span>
            </span>
            <br />
            <span className="mask-line block">
              <span style={{ "--d": "210ms" } as CSSProperties}>WITH</span>
            </span>
            <br />
            <span className="custom-light-blue-underline">
              <span className="blue-underline extended-left">
                <span className="mask-line">
                  <span style={{ "--d": "340ms" } as CSSProperties}>STRENGTH</span>
                </span>
              </span>
            </span>
          </h1>

          {/* Subheading H2 with Delayed Fade-Up */}
          <div
            className="anim-fade-up mt-4 md:mt-6"
            style={{ animationDelay: "560ms" }}
          >
            <h2
              className="h2-homepage-custom font-medium text-white"
              style={{
                textShadow: "0 0.05rem 0.75rem rgba(0,0,0,0.8)",
              }}
            >
              Leverage our strengths to build yours
            </h2>
          </div>
        </div>
      </div>

      {/* Subtle Scroll Cue */}
      <a
        href="#solutions-section"
        aria-label="Scroll to banking solutions"
        className="anim-float absolute bottom-7 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center gap-1 text-white/75 transition-colors hover:text-white md:flex"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.28em]">Explore</span>
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </a>

      {/* Bottom Gradient Accent Bar */}
      <div
        className="anim-bar-x absolute bottom-0 left-0 right-0 z-20 h-1.5"
        style={{
          background: "linear-gradient(90deg, rgba(48,188,237,0) 0%, rgba(48,188,237,1) 100%)",
          animationDelay: "400ms",
        }}
      />
    </section>
  );
}
