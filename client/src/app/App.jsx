import { BrowserRouter } from 'react-router-dom';
import { TooltipProvider } from '../components/ui/tooltip';
import AppRoutes from './AppRoutes';
import { AuthProvider } from './providers/AuthProvider';
import { ToastProvider } from './providers/ToastProvider';
import { WorkflowProgressProvider } from './providers/WorkflowProgressProvider';

export default function App() {
  return (
    <BrowserRouter>
      <TooltipProvider delayDuration={200}>
        <ToastProvider>
          <AuthProvider>
            <WorkflowProgressProvider>
              <AppRoutes />
            </WorkflowProgressProvider>
          </AuthProvider>
        </ToastProvider>
      </TooltipProvider>
    </BrowserRouter>
  );
}
