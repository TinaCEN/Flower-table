export const viewPlane = { rightX: 0.86, rightZ: -0.5, faceX: 0.5, faceZ: 0.86 }

export function setViewPlane(lookX: number, lookZ: number) {
  const len = Math.hypot(lookX, lookZ) || 1
  const lx = lookX / len
  const lz = lookZ / len
  viewPlane.faceX = -lx
  viewPlane.faceZ = -lz
  viewPlane.rightX = -lz
  viewPlane.rightZ = lx
}
