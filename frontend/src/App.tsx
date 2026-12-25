import Container from './container.tsx'
import LoginPage from './pages/auth_pages/login_page/LoginPage.tsx'
import HomePage from './pages/home_page/Home.tsx'
import SignupPage from './pages/auth_pages/signup_page/SignupPage.tsx'
import LandingPage from './pages/landing_page/LandingPage.tsx'
import NotFound from './pages/404/NotFound.tsx'
import WaitlistPage from './pages/auth_pages/waitlist_page/WaitlistPage.tsx'
import WelcomePage from './pages/welcome_page/WelcomePage.tsx'
import NewIdeaPage from './pages/new_idea_page/NewIdeaPage.tsx'
import ProfilePage from './pages/profile_page/ProfilePage.tsx'
import SettingsPage from './pages/settings_page/SettingsPage.tsx'
// import DashBoard from './pages/DashBoard.tsx'
import {Routes, Route} from 'react-router';
import {AuthProvider} from './context/AuthContext.tsx'
import {SessionProvider} from './session/SessionContext.tsx'
import RequireSession from './app_shell/RequireSession.tsx'
import GuestOnly from './app_shell/GuestOnly.tsx'
import NotificationViewport from './notifications/NotificationViewport.tsx'

// Pre-launch waiting-list mode: set VITE_WAITLIST_MODE=on to swap the signup
// and login routes for the waiting-list sheet and hide the auth nav chips.
// Flip the flag off (and redeploy) the day real accounts open. See WAITLIST.md.
const WAITLIST_MODE = import.meta.env.VITE_WAITLIST_MODE === 'on'

function App() {
  return (
    <>

    <AuthProvider>
    <SessionProvider>


        <Container>

            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/login"
                element={WAITLIST_MODE ? <WaitlistPage /> : <GuestOnly to="/home"><LoginPage /></GuestOnly>}
              />
              <Route
                path="/signup"
                element={WAITLIST_MODE ? <WaitlistPage /> : <GuestOnly to="/welcome"><SignupPage /></GuestOnly>}
              />
              <Route path="/welcome" element={<WelcomePage />} />
              <Route path="/home" element={<RequireSession><HomePage /></RequireSession>} />
              <Route path="/new-idea" element={<RequireSession><NewIdeaPage /></RequireSession>} />
              <Route path="/profile" element={<RequireSession><ProfilePage /></RequireSession>} />
              <Route path="/settings" element={<RequireSession><SettingsPage /></RequireSession>} />
              <Route path="*" element={<NotFound />} />
            </Routes>

        </Container>

        {/* Global notifications: one viewport for every route. */}
        <NotificationViewport />

    </SessionProvider>
    </AuthProvider>

    </>
  )
}

export default App
