/* Exact content, structure, and real extracted SVG/image assets from bancofcal.com */

export const HERO_VIDEO =
  "https://player.vimeo.com/progressive_redirect/playback/1215305291/rendition/720p/file.mp4%20%28720p%29.mp4?loc=external&signature=a670d4afc62efdd7982a4011e856b62eed470c1b2e2f87e9d583f95319abe10f";

export const SIGN_IN_OPTIONS = [
  { label: "Personal Online", href: "#/signin/personal", category: "Online Banking" },
  { label: "Business Online", href: "#/signin/business", category: "Online Banking" },
  { label: "Homeowner – Make Payment", href: "#/signin/personal", category: "HOA Services" },
  { label: "HOA Management – Login", href: "#/signin/business", category: "HOA Services" },
  { label: "Credit Card Holder", href: "#/dashboard/business-card", category: "Credit Cards" },
  { label: "Credit Card Program Manager", href: "#/dashboard/business-card", category: "Credit Cards" },
  { label: "BancEdge Merchant Portal", href: "#/dashboard/business-checking", category: "Payment Processing" },
  { label: "Asset-Based Lending (ABL) Portal", href: "#/dashboard/business-credit", category: "Lending" },
];

export type NavLinkItem = {
  name: string;
  desc: string;
  icon?: string;
  image?: string;
  logo?: string;
  href?: string;
};

export type NavSubgroup = {
  title: string;
  subtitle?: string;
  pictogram?: string;
  links: NavLinkItem[];
  keyLinks?: string[];
};

export type NavTopItem = {
  label: string;
  href: string;
  pictogram?: string;
  subgroups: NavSubgroup[];
  featured?: string;
};

export const NAV_LINKS: NavTopItem[] = [
  {
    label: "Business",
    href: "#/dashboard/business-checking",
    pictogram: "/real/Business-Banking-Header-Pictogram.svg",
    subgroups: [
      {
        title: "Business Banking Solutions",
        subtitle: "Banking built for businesses at every stage of growth",
        pictogram: "/real/Business-Banking-Header-Pictogram.svg",
        links: [
          {
            name: "Small Business Banking",
            desc: "Flexible banking and credit solutions to fuel your growth",
            icon: "/real/Small-Business-Banking-Icon-tight.svg",
            href: "#/dashboard/business-checking",
          },
          {
            name: "Middle Market Banking",
            desc: "Strategic banking, treasury and credit to scale operations",
            icon: "/real/Business-Banking-Icon-tight.svg",
            href: "#/dashboard/business-savings",
          },
          {
            name: "Commercial Banking",
            desc: "Advanced lending and treasury expertise for complex needs",
            icon: "/real/Commercial-Banking-Icon-tight.svg",
            href: "#/dashboard/business-credit",
          },
        ],
        keyLinks: ["Business Checking Account", "Business Deposit Account", "Business Insights"],
      },
      {
        title: "Commercial Real Estate & Treasury",
        subtitle: "Tailored lending and liquidity tools to scale and protect assets",
        links: [
          {
            name: "Commercial Real Estate Banking",
            desc: "Tailored lending solutions to acquire, build and expand properties",
            icon: "/real/Commercial-Banking-Icon-tight.svg",
            href: "#/dashboard/commercial-loan",
          },
          {
            name: "Global Treasury Management",
            desc: "Innovative tools to optimize liquidity, streamline payments & protect assets",
            icon: "/real/Business-Banking-Icon-tight.svg",
            href: "#/dashboard/business-checking",
          },
          {
            name: "BancEdge® Commercial Cards",
            desc: "Streamline company spending with commercial card controls & rewards",
            icon: "/real/BancEdge-CC-Icon-v1-tight.svg",
            logo: "/real/Logo_BancEdge_Gradient-v1.svg",
            href: "#/dashboard/business-card",
          },
        ],
        keyLinks: ["Client Stories", "Newsroom", "Payables & Receivables"],
      },
      {
        title: "Specialty & Venture Banking",
        subtitle: "Sector-focused teams who understand your industry",
        links: [
          {
            name: "Technology Banking",
            desc: "Innovative banking solutions for growing tech and disruptive ventures",
          },
          {
            name: "Life Sciences",
            desc: "Flexible capital for biotech, medical devices and health care innovators",
          },
          {
            name: "Fund Finance",
            desc: "Strategic credit and banking options built for venture and PE funds",
          },
        ],
        keyLinks: ["Media & Entertainment", "Community Associations", "Government Banking"],
      },
    ],
    featured: "National Reach, Local Expertise",
  },
  {
    label: "Personal",
    href: "#/dashboard/checking",
    pictogram: "/real/Personal-Banking-Pictogram.svg",
    subgroups: [
      {
        title: "Personal Banking",
        subtitle: "Smart, secure banking solutions to manage money with ease and confidence",
        pictogram: "/real/Personal-Banking-Pictogram.svg",
        links: [
          {
            name: "Checking Account",
            desc: "Everyday banking with flexible access via online and mobile tools",
            href: "#/dashboard/checking",
          },
          {
            name: "Savings & Investments",
            desc: "Grow your money with smart savings options and competitive rates",
            href: "#/dashboard/savings",
          },
          {
            name: "Certificates of Deposit (CDs)",
            desc: "Lock in guaranteed yields with flexible certificate terms",
            href: "#/dashboard/cd",
          },
        ],
        keyLinks: ["Client Care Center", "Locations", "Online Banking User Guides"],
      },
      {
        title: "Cards, Loans & Digital",
        subtitle: "Convenient tools and protections for every stage of life",
        links: [
          {
            name: "Online & Mobile Banking",
            desc: "Secure digital tools to manage your money anytime, anywhere",
            href: "#/dashboard",
          },
          {
            name: "Debit & Credit Cards",
            desc: "Simplify purchases directly from your account with built-in security",
            href: "#/dashboard/checking",
          },
          {
            name: "Home Loans & Car Loan Payments",
            desc: "Easily manage and schedule residential or auto payments online",
            href: "#/dashboard/mortgage",
          },
        ],
        keyLinks: ["Account Extras", "Security Center", "Open an Account"],
      },
    ],
    featured: "National Reach, Local Expertise",
  },
  {
    label: "Private Banking",
    href: "#/dashboard",
    pictogram: "/real/Pictogram-PB-padding.svg",
    subgroups: [
      {
        title: "Private Banking",
        subtitle: "Powered by personal relationships and innovative technology",
        pictogram: "/real/Pictogram-PB-padding.svg",
        links: [
          {
            name: "Dedicated Relationship Management",
            desc: "Senior private bankers aligned with your long-term financial goals",
          },
          {
            name: "Private Lending & Deposits",
            desc: "Custom credit structures, residential mortgages and bespoke liquidity",
          },
          {
            name: "Treasury & Wealth Resources",
            desc: "Secure digital banking and multi-entity cash management",
          },
        ],
        keyLinks: ["Business Insights", "Newsroom", "Client Stories"],
      },
    ],
    featured: "National Reach, Local Expertise",
  },
  {
    label: "Resources",
    href: "#",
    pictogram: "/real/About-Us-Pictogram.svg",
    subgroups: [
      {
        title: "About Us",
        subtitle: "Explore our leadership, values, news, performance and career opportunities",
        pictogram: "/real/About-Us-Pictogram.svg",
        links: [
          { name: "Leadership", desc: "Meet the executives shaping our vision and guiding our mission" },
          { name: "Corporate Sustainability", desc: "Advancing responsible business practices that strengthen communities" },
          { name: "Newsroom", desc: "Learn more about what’s happening at Banc of California" },
          { name: "Investor Relations", desc: "Access financial insights, governance updates and performance highlights" },
          { name: "Careers", desc: "Join a mission-driven team built on innovation, impact and growth" },
        ],
        keyLinks: ["Corporate Fact Sheet"],
      },
      {
        title: "Business Insights",
        subtitle: "Expert articles and insights to help you plan, grow and manage your business",
        links: [
          {
            name: "Business Planning",
            desc: "Insights and strategies to help you prepare, plan and move forward",
            image: "/real/GettyImages-1462139281.png",
          },
          {
            name: "Business Growth",
            desc: "Ideas and guidance to expand, scale and strengthen your business",
            image: "/real/GettyImages-2162553453.png",
          },
          {
            name: "Business Management",
            desc: "Expert advice to streamline operations and lead with confidence",
            image: "/real/GettyImages-2174202393.png",
          },
        ],
        keyLinks: ["Case Studies", "Fraud Awareness", "View All Business Insights"],
      },
      {
        title: "Community & Client Support",
        subtitle: "Secure, reliable and responsive support—whenever you need us",
        links: [
          { name: "Community Reinvestment", desc: "Empowering communities through financial education & housing access" },
          { name: "Locations & Hours", desc: "Find your nearest branch or ATM and view our current hours" },
          { name: "Contact & Client Care Center", desc: "Get in touch with our team for support, questions or guidance" },
          { name: "Information Security", desc: "Learn how we protect your financial information through robust security" },
        ],
        keyLinks: ["Learning Center", "Online Banking User Guides"],
      },
    ],
    featured: "National Reach, Local Expertise",
  },
  {
    label: "Client Stories",
    href: "#",
    subgroups: [
      {
        title: "Featured Client Stories",
        subtitle:
          "Learn how our approach to banking helps clients navigate challenges and seize opportunities at every stage",
        links: [
          {
            name: "Pressed Juicery",
            desc: "Pressed Juicery found a banking partner that understood its unique model and moved quickly to support national expansion.",
            logo: "/real/PressedJuicery-MainMenu.png",
          },
          {
            name: "Urban Villages",
            desc: "From vision to reality, Urban Villages turned ambition into America’s first carbon-positive hotel—with the financial strength and strategy to back it.",
            logo: "/real/UVI_Logo_Stacked_Black-MainMenu.png",
          },
          {
            name: "Talkiatry",
            desc: "Talkiatry scaled its telepsychiatry platform with the support of a bank that believed in its mission and understood the pace of health care innovation.",
            logo: "/real/Talkiatry_logo-MainMenu.png",
          },
        ],
        keyLinks: ["View All Client Stories"],
      },
    ],
    featured: "Every client has an amazing story",
  },
];

export const SOLUTIONS_CARDS = [
  {
    title: "Business Banking Solutions",
    image: "/Home-Page-Business-Banking.png",
    copy: "Flexible banking, credit and treasury solutions tailored to fuel your business growth at every stage.",
    href: "#/dashboard/business-checking",
  },
  {
    title: "Solutions by Industry",
    image: "/Home-Page-Industry-1.png",
    copy: "Industry expertise that understands the unique regulatory, seasonal and operational demands of your sector.",
    href: "#/dashboard",
  },
  {
    title: "Personal Banking Solutions",
    image: "/Home-Page-Personal-Banking-1.png",
    copy: "Smart, secure banking with online & mobile tools, high-yield savings, checking and lending.",
    href: "#/dashboard/checking",
  },
];

export const CLIENT_TESTIMONIAL = {
  heading: "HEAR FROM OUR BUSINESS CLIENTS",
  quote:
    "“Banc of California understands the challenges you’re going through, and they’re willing to work with you and be flexible.”",
  name: "Andrew Altshule",
  role: "CEO, Outdoor Products",
  image: "/Andrew-Altshule.png",
  background: "/real/foundation-testimonial-carousel-background@2x.png",
  calloutTitle: "Every client has an amazing story",
  calloutLink: "LEARN MORE",
  calloutSr: "about Outdoor Products",
};

export const HELP_CARDS = [
  {
    title: "Let’s Connect",
    icon: "/Headset-icon-black.svg",
    href: "#/signin",
  },
  {
    title: "Find a Branch",
    icon: "/Online-form-icon-black.svg",
    href: "#/signin",
  },
  {
    title: "Business Insights",
    icon: "/Laptop-icon-black.svg",
    href: "#/dashboard/business-checking",
  },
  {
    title: "Military Business Banc Account",
    icon: "/real/HandShake-icon-navy.svg",
    href: "#/open-account",
  },
];

export const INDUSTRY_CARDS = [
  {
    title: "Media & Entertainment Banking",
    image: "/Home-Page-Media.png",
    copy: "Dedicated financing and treasury solutions for film, TV, digital entertainment and production companies.",
    href: "#/dashboard/business-checking",
  },
  {
    title: "Community Associations",
    image: "/Home-Page-Community-Associations.png",
    copy: "Specialized deposit and payment management built for homeowners associations and property managers.",
    href: "#/dashboard/business-savings",
  },
  {
    title: "Government Banking",
    image: "/Home-Page-Government.png",
    copy: "Strategic banking, public fund deposits and treasury services for municipal and public sector entities.",
    href: "#/dashboard/commercial-loan",
  },
];

export const FOOTER_COLUMNS = [
  {
    title: "Banc of California",
    links: [
      "Business Banking",
      "Personal Banking",
      "Private Banking",
      "Solutions by Industry",
      "Business Insights",
      "Client Stories",
    ],
  },
  {
    title: "About Us",
    links: [
      "Meet Our Leadership Team",
      "Investor Relations",
      "Newsroom",
      "Community Reinvestment",
      "Careers",
    ],
  },
  {
    title: "Client Support",
    links: [
      "Contact and Client Care Center",
      "Locations",
      "Terms of Use",
      "Information Security",
      "Privacy Policy",
      "Accessibility",
      "FDIC Information",
      "Cookie Preferences",
    ],
  },
];
