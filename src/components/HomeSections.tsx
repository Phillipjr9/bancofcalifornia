import { useState } from "react";
import { CLIENT_TESTIMONIAL, HELP_CARDS, INDUSTRY_CARDS, SOLUTIONS_CARDS } from "../data";
import { Reveal } from "../lib/motion";
import { ArrowRight, CloseIcon, PhoneIcon } from "./icons";

export function HomeSections() {
  const [storyOpen, setStoryOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <div className="w-full bg-white">
      {/* ========================================================
          1. FIND THE RIGHT SOLUTIONS TO FIT YOUR NEEDS
          ======================================================== */}
      <section id="solutions-section" className="px-4 pb-16 pt-20 sm:px-6 md:pt-28">
        <div className="mx-auto max-w-[1320px]">
          {/* Centered Heading & Intro */}
          <Reveal className="mx-auto mb-16 max-w-4xl text-center">
            <h2 className="h2-48px-extrabold text-[#011a29]">
              FIND THE RIGHT SOLUTIONS TO FIT YOUR NEEDS
            </h2>
            <div className="mt-6 text-xl font-normal leading-relaxed text-[#5b6770] md:text-2xl">
              <p>Whether you’re growing a business or managing personal finances, we offer guidance every step of the way.</p>
              <p className="mt-1">Explore tailored banking solutions designed to move you forward with confidence.</p>
            </div>
          </Reveal>

          {/* 3-Card Grid with Staggered Scroll Reveal */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
            {SOLUTIONS_CARDS.map((card, i) => (
              <Reveal key={card.title} delay={i * 140}>
                <a
                  href={card.href}
                  className="boc-card lift group block rounded-sm shadow-md"
                  style={{ backgroundImage: `url('${card.image}')` }}
                >
                  {/* Bottom dark gradient for text contrast */}
                  <div className="boc-card-gradient" />

                  {/* Card Text Content with Hover Transition */}
                  <div className="boc-card-wrapper">
                    <h3 className="mb-2 text-2xl font-bold leading-tight text-white lg:text-[28px]">
                      {card.title}
                    </h3>

                    {/* Copy revealed on hover */}
                    <p className="boc-card-copy mb-4 hidden text-sm leading-relaxed text-white/95 lg:text-[15px]">
                      {card.copy}
                    </p>

                    <div className="flex items-center gap-2 text-base font-bold uppercase tracking-wider text-white transition-colors group-hover:text-[#30bced]">
                      <span>Learn More</span>
                      <ArrowRight className="h-4 w-4 transform transition-transform group-hover:translate-x-1.5" />
                    </div>
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================
          2. HEAR FROM OUR BUSINESS CLIENTS
          ======================================================== */}
      <section
        className="relative w-full bg-[#fdf3cb]/75 bg-cover bg-center py-20 lg:py-28 overflow-hidden border-t border-b border-[#dddbdb]/60"
        style={{
          backgroundImage: `url('${CLIENT_TESTIMONIAL.background}')`,
        }}
      >
        <img
          src="/real/Refresh-BOC-mark-light-gray.svg"
          alt=""
          className="pointer-events-none absolute -left-16 top-1/2 h-[460px] w-auto -translate-y-1/2 opacity-45"
          aria-hidden
        />
        <div className="relative mx-auto max-w-[1320px] px-4 sm:px-6">
          <div className="relative flex flex-col items-center justify-between gap-12 lg:flex-row lg:gap-8">
            {/* Quote Card (Left) */}
            <Reveal className="z-10 w-full lg:w-[55%]">
              <div className="rounded-2xl border border-white bg-white/75 p-8 shadow-sm backdrop-blur-sm sm:p-12">
                <h2 className="mb-6 text-sm font-extrabold uppercase tracking-widest text-[#001b2c]">
                  {CLIENT_TESTIMONIAL.heading}
                </h2>
                <blockquote className="mb-8 font-serif text-2xl italic leading-relaxed text-[#001b2c] sm:text-3xl">
                  {CLIENT_TESTIMONIAL.quote}
                </blockquote>
                <div>
                  <div className="text-lg font-bold text-[#001b2c]">{CLIENT_TESTIMONIAL.name}</div>
                  <div className="text-sm font-normal text-[#5b6770]">{CLIENT_TESTIMONIAL.role}</div>
                </div>
              </div>
            </Reveal>

            {/* Client Portrait & Callout (Right) */}
            <Reveal delay={180} className="relative flex min-h-[440px] w-full items-end justify-center sm:min-h-[500px] lg:w-[45%]">
              {/* Actual Andrew Altshule cutout image */}
              <img
                src={CLIENT_TESTIMONIAL.image}
                alt="Andrew Altshule, CEO, Outdoor Products"
                className="z-10 max-h-[480px] w-auto object-contain transition-transform duration-700 hover:scale-[1.03]"
              />

              {/* Overlapping Callout Box */}
              <div className="lift absolute -bottom-6 right-0 z-20 max-w-[320px] rounded-xl bg-[#516f82] p-7 text-white shadow-xl sm:right-4 sm:p-8">
                <p className="mb-5 text-xl font-bold leading-tight sm:text-2xl">
                  {CLIENT_TESTIMONIAL.calloutTitle}
                </p>
                <button
                  type="button"
                  onClick={() => setStoryOpen(true)}
                  className="boc-pill-btn press cursor-pointer"
                >
                  {CLIENT_TESTIMONIAL.calloutLink}
                  <span className="sr-only"> {CLIENT_TESTIMONIAL.calloutSr}</span>
                </button>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ========================================================
          3. HOW CAN WE HELP YOU?
          ======================================================== */}
      <section className="bg-[#e9ebed] px-4 py-20 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-[1320px]">
          <Reveal>
            <h2 className="h2-48px-extrabold mb-14 text-center text-[#011a29]">
              HOW CAN WE HELP YOU?
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HELP_CARDS.map((card, i) => (
              <Reveal key={card.title} delay={i * 100}>
                <a
                  href={card.href}
                  className="carousel-html-hover-btn group flex h-full flex-col items-center rounded-lg border border-white bg-white p-8 text-center shadow-sm transition-all hover:border-[#007db6] sm:p-10"
                >
                  <div className="mb-6 flex h-20 w-20 items-center justify-center transition-transform duration-300 group-hover:scale-110">
                    <img
                      src={card.icon}
                      alt={card.title}
                      className="max-h-16 max-w-16 object-contain"
                    />
                  </div>
                  <h3 className="text-xl font-bold leading-snug text-[#011a29] transition-colors group-hover:text-[#007db6]">
                    {card.title}
                  </h3>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================
          4. INDUSTRY-TAILORED BANKING SOLUTIONS
          ======================================================== */}
      <section className="px-4 py-20 sm:px-6 md:py-28">
        <div className="mx-auto max-w-[1320px]">
          {/* Centered Heading & Intro */}
          <Reveal className="mx-auto mb-16 max-w-4xl text-center">
            <h2 className="h2-48px-extrabold text-[#011a29]">
              INDUSTRY-TAILORED BANKING SOLUTIONS
            </h2>
            <div className="mt-6 text-xl font-normal leading-relaxed text-[#5b6770] md:text-2xl">
              <p>
                We deliver strategic financing and banking solutions to help businesses grow and thrive. With deep experience in a wide range of industries, we understand the demands of your business. As your financial partner, our experienced teams work alongside you to help move your business forward.
              </p>
            </div>
          </Reveal>

          {/* 3-Card Grid with Staggered Scroll Reveal */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
            {INDUSTRY_CARDS.map((card, i) => (
              <Reveal key={card.title} delay={i * 140}>
                <a
                  href={card.href}
                  className="boc-card lift group block rounded-sm shadow-md"
                  style={{ backgroundImage: `url('${card.image}')` }}
                >
                  {/* Bottom dark gradient for text contrast */}
                  <div className="boc-card-gradient" />

                  {/* Card Text Content with Hover Transition */}
                  <div className="boc-card-wrapper">
                    <h3 className="mb-2 text-2xl font-bold leading-tight text-white lg:text-[28px]">
                      {card.title}
                    </h3>

                    {/* Copy revealed on hover */}
                    <p className="boc-card-copy mb-4 hidden text-sm leading-relaxed text-white/95 lg:text-[15px]">
                      {card.copy}
                    </p>

                    <div className="flex items-center gap-2 text-base font-bold uppercase tracking-wider text-white transition-colors group-hover:text-[#30bced]">
                      <span>Learn More</span>
                      <ArrowRight className="h-4 w-4 transform transition-transform group-hover:translate-x-1.5" />
                    </div>
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Authentic Banc of California Floating Contact Button (/real/Floating-Contact-Button-Icon-1.svg) */}
      <button
        type="button"
        onClick={() => setContactOpen(!contactOpen)}
        aria-label="Contact Banc of California"
        className="anim-fab-pulse press fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#007db6] bg-white shadow-xl transition-transform hover:scale-110"
      >
        <img
          src="/real/Floating-Contact-Button-Icon-1.svg"
          alt=""
          className="h-7 w-7 object-contain"
        />
      </button>

      {contactOpen && (
        <div className="anim-modal fixed bottom-24 right-6 z-50 w-80 rounded-xl border-t-4 border-[#007db6] bg-white p-5 text-[#011a29] shadow-2xl">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#007db6]">
                Client Care Center
              </p>
              <h3 className="mt-0.5 font-display text-base font-extrabold">How can we help you?</h3>
            </div>
            <button
              type="button"
              onClick={() => setContactOpen(false)}
              className="rounded p-1 text-[#5b6770] hover:bg-gray-100"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <a
              href="tel:+18777702262"
              className="flex items-center gap-2 rounded-lg bg-[#f4f7f9] p-3 font-bold text-[#011a29] hover:text-[#007db6]"
            >
              <PhoneIcon className="h-4 w-4 text-[#007db6]" />
              877-770-BANC (2262)
            </a>
            <a
              href="#/dashboard"
              className="block rounded-lg bg-[#007db6] p-3 text-center font-extrabold uppercase tracking-wider text-white hover:bg-[#00608c]"
            >
              Open Online Banking
            </a>
            <a
              href="#/open-account"
              className="block rounded-lg border border-[#011a29] p-2.5 text-center font-extrabold uppercase tracking-wider text-[#011a29] hover:border-[#007db6] hover:text-[#007db6]"
            >
              Open an Account
            </a>
          </div>
        </div>
      )}

      {/* Client Story Modal when "LEARN MORE about Outdoor Products" is clicked */}
      {storyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#001b2c]/70 p-4 backdrop-blur-xs"
          onClick={() => setStoryOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border-t-4 border-[#007db6] bg-white p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#007db6]">
                  Client Story Spotlight
                </p>
                <h3 className="mt-1 font-display text-2xl font-extrabold text-[#011a29]">
                  Outdoor Products
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStoryOpen(false)}
                className="rounded p-1 text-[#5b6770] hover:bg-gray-100"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <blockquote className="mt-4 font-serif text-lg italic leading-relaxed text-[#001b2c]">
              {CLIENT_TESTIMONIAL.quote}
            </blockquote>
            <p className="mt-3 text-sm font-bold text-[#011a29]">
              {CLIENT_TESTIMONIAL.name} —{" "}
              <span className="font-normal text-[#5b6770]">{CLIENT_TESTIMONIAL.role}</span>
            </p>
            <p className="mt-4 text-xs leading-relaxed text-[#5b6770]">
              Banc of California partnered with Outdoor Products to structure a flexible commercial
              revolving line of credit and treasury management suite tailored to seasonal inventory
              cycles.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#/dashboard/business-checking"
                className="rounded-full bg-[#007db6] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#00608c]"
              >
                Explore Business Banking
              </a>
              <button
                type="button"
                onClick={() => setStoryOpen(false)}
                className="rounded-full border border-gray-300 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#011a29]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
