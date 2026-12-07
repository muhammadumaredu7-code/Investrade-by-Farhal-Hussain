
import Contact from '../../components/client/Contact.jsx';
import Hero from '../../components/client/Hero';
import MainAbout from '../../components/client/mainAbout.jsx';
import MainBlog from '../../components/client/mainBlog.jsx';
import Reviews from '../../components/client/Reviews.jsx';
import Team from '../../components/client/teamMember.jsx';
import DreamSection from '../../components/client/subComponent/Dream.jsx';
import Ticker from '../../components/client/subComponent/Ticker.jsx';


const Home = () => {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#020602] text-white">
      
      <main>
        <Hero />
        <Ticker />
        <MainAbout />
        <DreamSection />
        <Reviews />
        <MainBlog />
        <Team />
        <Contact />
      </main>
      
    </div>
  );
};

export default Home;