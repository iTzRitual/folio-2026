import { Html } from "@react-three/drei";
import { createContext, useContext, useMemo, type ComponentProps, type RefObject } from "react";
import { Vector3 } from "three";

type Props = ComponentProps<typeof Html>;
type Projection = NonNullable<Props["calculatePosition"]>;
type OverlayRoot = RefObject<HTMLElement | null> | null;

export const HiddenOverlayRoot = createContext<OverlayRoot>(null);

function portfolioProjection(hidden: OverlayRoot, calculatePosition?: Projection): Projection {
  const point = new Vector3();
  let last = [0, 0];
  return (object, camera, size) => {
    if (hidden?.current) return last;
    if (calculatePosition) {
      last = calculatePosition(object, camera, size);
    } else {
      point.setFromMatrixPosition(object.matrixWorld).project(camera);
      const x = (1 + point.x) * size.width / 2;
      const y = (1 - point.y) * size.height / 2;
      if (x !== last[0] || y !== last[1]) last = [x, y];
    }
    return last;
  };
}

export function PortfolioHtml({ calculatePosition, ...props }: Props) {
  const hidden = useContext(HiddenOverlayRoot);
  const project = useMemo(() => portfolioProjection(hidden, calculatePosition), [hidden, calculatePosition]);
  return <Html {...props} calculatePosition={project} />;
}
