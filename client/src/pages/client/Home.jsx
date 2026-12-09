
import Contact from '../../components/client/Contact.jsx';
import Hero from '../../components/client/Hero';
import MainAbout from '../../components/client/mainAbout.jsx';
import MainBlog from '../../components/client/mainBlog.jsx';
import Reviews from '../../components/client/Reviews.jsx';
import Team from '../../components/client/teamMember.jsx';
import DreamSection from '../../components/client/subComponent/Dream.jsx';
import Multicards from '../../components/client/subComponent/Multicards.jsx';
import Ticker from '../../components/client/subComponent/Ticker.jsx';
import { useAuth } from '../../context/authContext.js';


const Home = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen overflow-x-clip bg-[#020602] text-white">
      
      <main>
        <Hero />
        <Ticker />
        <MainAbout />
        <DreamSection />
        <Multicards />
        <Reviews />
        <MainBlog />
        {user?.role === 'admin' && <Team />}
        <Contact />
      </main>
      
    </div>
  );
};

export default Home;