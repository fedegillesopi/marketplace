"use client";

import { useEffect, useState } from "react";
import { getStripeStatus } from "@/lib/actions/stripe";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, XCircle, Loader2 } from "lucide-react";

interface StripeStatus {
  connected: boolean;
  accountId?: string;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
}

export function SellerStatus() {
  const [status, setStatus] = useState<StripeStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStatus() {
      const result = await getStripeStatus();
      if (!("error" in result)) {
        setStatus(result);
      }
      setLoading(false);
    }
    fetchStatus();
  }, []);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-6">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!status?.connected) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Payment Account</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Connect your Stripe account to receive payments from buyers.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Payment Account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm">Account connected</span>
          <Badge variant="default">
            <CheckCircle className="mr-1 h-3 w-3" />
            Connected
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">Accept payments</span>
          {status.chargesEnabled ? (
            <Badge variant="default">
              <CheckCircle className="mr-1 h-3 w-3" />
              Enabled
            </Badge>
          ) : (
            <Badge variant="secondary">
              <XCircle className="mr-1 h-3 w-3" />
              Pending
            </Badge>
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">Receive payouts</span>
          {status.payoutsEnabled ? (
            <Badge variant="default">
              <CheckCircle className="mr-1 h-3 w-3" />
              Enabled
            </Badge>
          ) : (
            <Badge variant="secondary">
              <XCircle className="mr-1 h-3 w-3" />
              Pending
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
