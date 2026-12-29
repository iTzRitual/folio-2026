const { asin, atan2, cos, sin } = Math

function ramp(start: number, end: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

export function cratePose(index: number, position: number, aspect: number, count: number) {
  const d = index - position
  const progress = position / Math.max(1, count - 1)
  const wide = ramp(0.49, 1.4, aspect)
  const scale = Math.min(0.74 + 0.41 * ramp(0.76, 1.56, aspect), aspect * 1.55)
  const pitch = 0.72 - 0.64 * wide
  const yaw = -0.055 - 0.875 * wide
  const pan = 0.03 + wide * (0.45 * progress - 0.089 - 0.213 * ramp(1.25, 0, position))
  const framingY = -0.09 + 0.058 * wide - 0.09 * wide * (1 - wide)

  const lift = ramp(1, 0, Math.abs(d))
  const fold = ramp(0.07, -1.03, d)
  const tilt = -0.61 + 0.47 * wide + (1.14 - 0.236 * wide) * fold
    - 0.012 * d - 0.2 * ramp(-0.08, 0.93, d)
  const turn = 0.54 * wide * ramp(0.73, 0, Math.abs(d))
  const roll = 0.021 * sin(2.37 * index + 0.5) + 0.064 * wide * lift

  const spacing = 0.051 + 0.06 * ramp(0, 0.9, d)
  const frontGap = 0.245 + (0.008 + 0.127 * progress) * wide
  const pivotZ = -d * spacing + frontGap * ramp(0.04, -0.63, d) - 0.234 * ramp(-0.06, 0.77, d)
  const clearance = (0.43 + 0.66 * ramp(0.26, 0.65, wide)) * wide * (1 - wide)
  const height = 0.5 + (0.105 + 0.089 * wide + clearance) * lift
  const lateral = 0.016 * sin(4.44 * index) - 0.236 * wide * (1 - lift) * ramp(0.86, -0.88, d)

  const localY = height * cos(tilt) - 0.51
  const localZ = pivotZ + height * sin(tilt)
  const depth = cos(yaw) * localZ - sin(yaw) * lateral
  const x = cos(yaw) * lateral + sin(yaw) * localZ + pan
  const y = cos(pitch) * localY - sin(pitch) * depth + framingY
  const z = sin(pitch) * localY + cos(pitch) * depth

  const normalX = cos(yaw) * sin(turn) + sin(yaw) * cos(tilt) * cos(turn)
  const normalZ = cos(yaw) * cos(tilt) * cos(turn) - sin(yaw) * sin(turn)
  const rightX = cos(yaw) * cos(turn) - sin(yaw) * cos(tilt) * sin(turn)
  const rx = pitch + atan2(sin(tilt) * cos(turn), normalZ)
  const ry = asin(normalX)
  const rz = roll + atan2(-sin(yaw) * sin(tilt), rightX)

  return { x: x * scale, y: y * scale, z: z * scale, rx, ry, rz, scale, record: 0 }
}
