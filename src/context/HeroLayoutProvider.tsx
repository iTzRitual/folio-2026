import { useFolioStudy } from "@/context/FolioStudyContext";
import { mobileComposition } from "@/lib/mobileComposition";
import { useThree } from "@react-three/fiber";
import { ReactNode, useMemo } from "react";
import {
  HeroLayoutContextProvider,
  HeroLayoutContextType,
} from "@/context/HeroLayoutContext";
import {
  AnimationContextProvider,
  AnimationContextType,
} from "@/context/AnimationContext";
import { calculateHeroSafeZone } from "@/lib/heroSafeZone";
import { CONFIG } from "@/config/constants";

interface HeroLayoutProviderProps {
  children: ReactNode;
  startAnimation: boolean;
}

export function HeroLayoutProvider({
  children,
  startAnimation,
}: HeroLayoutProviderProps) {
  const { size } = useThree();
  const device = useFolioStudy()?.device;
  const viewport = useMemo(() => {
    const height = 2 * Math.tan(CONFIG.scene.CAMERA_FOV * Math.PI / 360) * CONFIG.scene.CAMERA_REST_Z;
    return { width: height * size.width / size.height, height };
  }, [size.width, size.height]);

  const layoutValue: HeroLayoutContextType = useMemo(() => {
    const pxTo3DWidth = viewport.width / size.width;
    const pxTo3DHeight = viewport.height / size.height;

    const {
      marginX: marginXPx,
      marginY: marginYPx,
      extraMarginX: extraMarginXPx,
    } = calculateHeroSafeZone({
      viewportWidth: size.width,
      viewportHeight: size.height,
    });

    const mobile = mobileComposition(size.width, size.height, device);
    const marginX = (mobile.compact ? mobile.edge : marginXPx) * pxTo3DWidth;
    const marginY = marginYPx * pxTo3DHeight;
    const extraMarginX = extraMarginXPx * pxTo3DWidth;

    const leftX = -viewport.width / 2 + marginX;
    const rightX = viewport.width / 2 - marginX;

    const middleSpaceHeight = viewport.height - 2 * marginY;
    const frHeight = middleSpaceHeight / 3;

    const row3TopY = viewport.height / 2 - marginY - frHeight;
    const row3BottomY = -viewport.height / 2 + marginY + frHeight;

    const contentWidth = viewport.width - 2 * marginX;
    const titleFontSize = contentWidth * CONFIG.heroLayout.TITLE_FONT_SIZE;
    const signature = mobile.tablet ? CONFIG.mobile.STUDIO.VERTICAL_RAIL.TABLET_SIGNATURE : 1;
    const titleSettledFontSize = titleFontSize * CONFIG.title.TARGET_SCALE * signature;
    const titleY =
      -viewport.height / 2 +
      marginY +
      titleFontSize * CONFIG.heroLayout.TITLE_FONT_VISUAL_OFFSET;
    const titleSettledBottomY = mobile.compact
      ? viewport.height / 2 - (mobile.masthead + mobile.signature) * pxTo3DHeight
      :
      titleY + viewport.height * CONFIG.heroLayout.TITLE_Y_MULTIPLIER - titleSettledFontSize;

    const viewportMinDimension = Math.min(
      viewport.width - extraMarginX * 2,
      viewport.height,
    );
    const responsiveScale = mobile.compact
      ? Math.min(viewport.width * (mobile.horizontal ? .56 : 1.51), viewport.height * (mobile.horizontal ? .82 : .68)) / 8
      : viewportMinDimension / 8;

    const grabAreaRadius = responsiveScale * 1.3;
    const stickyAreaRadius = responsiveScale * 1.75;

    return {
      size,
      viewport,
      pxTo3DWidth,
      pxTo3DHeight,
      marginX,
      marginY,
      leftX,
      rightX,
      row3TopY,
      row3BottomY,
      titleFontSize,
      titleSettledFontSize,
      titleY,
      titleSettledBottomY,
      viewportMinDimension,
      responsiveScale,
      grabAreaRadius,
      stickyAreaRadius,
    };
  }, [viewport, size, device]);

  const animationValue: AnimationContextType = useMemo(
    () => ({
      startTrigger: startAnimation,
    }),
    [startAnimation],
  );

  return (
    <HeroLayoutContextProvider value={layoutValue}>
      <AnimationContextProvider value={animationValue}>
        {children}
      </AnimationContextProvider>
    </HeroLayoutContextProvider>
  );
}
