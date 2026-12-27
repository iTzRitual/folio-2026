export const APERTURE = {
  crop: { width: 864, height: 540 },
  image: { width: 960, height: 1280 },
  silhouette: {
    yaw: -.239,
    roll: .126,
    pitch: .045,
    release: [.415, .966],
  },
  eyeOffset: [-.015, -.018],
  zoom: 4.12,
  settle: [.36, .394],
  shutter: [.334, .536],
  photo: [.43, .516],
  page: [.377, .493],
  flare: .79,
} as const;
