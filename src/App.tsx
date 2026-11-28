/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NeonTurboGame } from './components/NeonTurboGame';

export default function App() {
  return (
    <main className="min-h-dvh w-full bg-[#090a15] text-slate-100 flex flex-col items-center justify-center px-3 py-3 overflow-hidden">
      <NeonTurboGame />
    </main>
  );
}
