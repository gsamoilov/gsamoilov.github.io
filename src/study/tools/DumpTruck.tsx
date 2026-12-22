// Easter egg: type one of EGGS into the calculator and a dump truck pulls up and tips a load of 😂 onto the screen.
import { useEffect, useRef } from 'preact/hooks';
import { toast } from '../ui';

export const EGGS = ['67', '69', '420', '80085', '8008135'];
/** three.js and the truck, only fetched once somebody types one of the numbers. */
export const loadTruck = () => import('../../three/dumpTruck');

export function DumpTruck({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false, stop = () => {};
    loadTruck()
      .then(({ mountDumpTruck }) => mountDumpTruck(canvas.current!, onDone))
      .then((s) => (gone ? s() : (stop = s)))
      .catch(() => (toast('😂😂😂'), onDone())); // no WebGL, or offline
    return () => ((gone = true), stop());
  }, []);
  return <canvas ref={canvas} class="dump-truck" aria-hidden="true" />;
}
