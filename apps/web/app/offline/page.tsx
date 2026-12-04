"use client";

import React from "react";
import Link from "next/link";
import { WifiOff, RefreshCw } from "lucide-react";
import { LiquidButton, LiquidCard } from "@khoihub/ui";

export default function OfflinePage() {
  return (
    <div className="max-w-md mx-auto mt-14">
      <LiquidCard elevated className="p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
          <WifiOff className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold">KHOIHUB is Offline</h1>
        <p className="text-sm text-[var(--kh-text-secondary)]">
          Cannot reach your Windows KHOIHUB host right now. Check that your PC is awake,
          KHOIHUB is running, and both devices share the same Wi-Fi network.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <LiquidButton variant="primary" onClick={() => window.location.reload()}>
            <RefreshCw className="w-4 h-4" />
            Retry
          </LiquidButton>
          <Link href="/">
            <LiquidButton variant="glass">Home</LiquidButton>
          </Link>
        </div>
      </LiquidCard>
    </div>
  );
}
