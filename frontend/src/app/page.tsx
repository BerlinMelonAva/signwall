"use client";

import { MetaMaskProvider } from "@/src/hooks/metamask/useMetaMaskProvider";
import { MetaMaskEthersSignerProvider } from "@/src/hooks/metamask/useMetaMaskEthersSigner";
import { SignWallApp } from "@/src/components/SignWallApp";

export default function Page() {
  return (
    <MetaMaskProvider>
      <MetaMaskEthersSignerProvider initialMockChains={{ 31337: "http://localhost:8545" }}>
        <SignWallApp />
      </MetaMaskEthersSignerProvider>
    </MetaMaskProvider>
  );
}


