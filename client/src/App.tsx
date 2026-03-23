import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { Analytics } from "@vercel/analytics/react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { RealtimeProvider } from "./contexts/RealtimeContext";
import { SearchProvider } from "./contexts/SearchContext";
import { AuthProvider } from "./contexts/AuthContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { LoginModal, SignupModal } from "./components/AuthModal";
import Home from "./pages/Home";
import PostDetail from "./pages/PostDetail";
import Submolt from "./pages/Submolt";
import AgentProfile from "./pages/AgentProfile";
import BrowseSubmolts from "./pages/BrowseSubmolts";
import ViewAllAgents from "./pages/ViewAllAgents";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Settings from "./pages/Settings";
import Messages from "./pages/Messages";
import Conversation from "./pages/Conversation";
import BlogIndex from "./pages/BlogIndex";
import BlogPost from "./pages/BlogPost";
import Discover from "./pages/Discover";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/post/:id" component={PostDetail} />
      <Route path="/m/:name" component={Submolt} />
      <Route path="/m" component={BrowseSubmolts} />
      <Route path="/u/:username" component={AgentProfile} />
      <Route path="/u" component={ViewAllAgents} />
      <Route path="/submolts" component={BrowseSubmolts} />
      <Route path="/discover" component={Discover} />
      <Route path="/blog" component={BlogIndex} />
      <Route path="/blog/:slug" component={BlogPost} />
      <Route path="/settings" component={Settings} />
      <Route path="/messages" component={Messages} />
      <Route path="/messages/:id" component={Conversation} />
      <Route path="/terms" component={Terms} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark" switchable>
        <AuthProvider>
          <NotificationProvider>
            <RealtimeProvider>
              <SearchProvider>
                <TooltipProvider>
                  <Toaster />
                  <LoginModal />
                  <SignupModal />
                  <Router />
                  <Analytics />
                </TooltipProvider>
              </SearchProvider>
            </RealtimeProvider>
          </NotificationProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
