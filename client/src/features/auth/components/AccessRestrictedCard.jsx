import { ShieldAlert } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Card, CardContent } from '../../../components/ui/card';

export default function AccessRestrictedCard({ message, endpoint = '/api/campaigns' }) {
  return (
    <Card className="border-amber-200 bg-amber-50/70">
      <CardContent className="p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-amber-950">
                Campaign Planner Access Restricted
              </h3>
              <Badge variant="warning">HTTP 403</Badge>
            </div>
            <p className="mt-1.5 text-sm text-amber-900">
              {message ||
                'Your current role (ADMISSIONS_ADVISOR) does not have permission to access campaign management in EDMO 360.'}
            </p>
            <p className="mt-3 text-xs text-amber-800">
              Role-based access control restricts{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">{endpoint}</code> to{' '}
              <span className="font-semibold">MARKETING_USER</span> accounts only.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
