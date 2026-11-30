import { useEffect } from "react";
import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { HomeSections } from "./components/HomeSections";
import { Footer } from "./components/Footer";
import { SignIn } from "./pages/SignIn";
import { OpenAccount } from "./pages/OpenAccount";
import { Locations } from "./pages/Locations";
import { Dashboard } from "./pages/Dashboard";
import { AdminConsole } from "./pages/AdminConsole";
import { useRoute } from "./lib/router";
import { hydrateFromDatabase } from "./lib/dbSync";

export default function App() {
  const route = useRoute();

  useEffect(() => {
    void hydrateFromDatabase();
  }, []);

  if (route.page === "signin") return (<div key="signin" className="anim-fade"><SignIn initialPortal={route.portal} /></div>);
  if (route.page === "open-account") return (<div key="open" className="anim-fade"><OpenAccount /></div>);
  if (route.page === "locations") return (<div key="locations" className="anim-fade"><Locations /></div>);
  if (route.page === "dashboard") return (<div key="dashboard" className="anim-fade"><Dashboard section={route.section} /></div>);
  if (route.page === "admin") return (<div key="admin" className="anim-fade"><AdminConsole section={route.section} /></div>);

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#011a29]">
      <Nav />
      <main className="flex-1">
        <Hero />
        <HomeSections />
      </main>
      <Footer />
    </div>
  );
}
