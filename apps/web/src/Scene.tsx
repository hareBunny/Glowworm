import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import type { ReactNode } from "react";

export function Scene({ children }: { children: ReactNode }) {
  const target = useMotionValue(0);
  const x = useSpring(target, { stiffness: 60, damping: 18 });
  const coast = useTransform(x, (v) => v * -0.4);
  const grass = useTransform(x, (v) => v * -1.2);
  const reduced = useReducedMotion();
  return (
    <section
      className="hero"
      onPointerMove={(e) => {
        if (!reduced && e.pointerType === "mouse")
          target.set(22 * (e.clientX / innerWidth - 0.5));
      }}
      onPointerLeave={() => target.set(0)}
    >
      <div className="scene" aria-hidden="true">
        <motion.div className="clouds" style={{ x }}>
          <img src="/clouds.png" alt="" />
        </motion.div>
        <motion.img src="/coast.png" style={{ x: coast }} alt="" />
        <motion.img src="/grass.png" style={{ x: grass }} alt="" />
        <motion.div className="cat" style={{ x: grass }}>
          <img src="/cat.png" alt="" />
        </motion.div>
      </div>
      {children}
    </section>
  );
}
