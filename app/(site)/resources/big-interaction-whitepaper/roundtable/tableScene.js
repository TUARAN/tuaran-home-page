import {
  CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  OrthographicCamera, Scene, TorusGeometry, WebGLRenderer,
} from 'three'

// Match the DOM seat ellipse in normalized coordinates, including narrow screens.
export function mountTable(canvas, rank) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new Scene()
  const camera = new OrthographicCamera(-5, 5, 3, -3, 0.1, 50)
  const key = new DirectionalLight(0xfffaff, 3)
  key.position.set(-4, 6, 3)
  scene.add(key, new HemisphereLight(0xe1f6ff, 0x6889aa, 1.8))

  function mesh(geometry, color, y) {
    const object = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.25 }))
    object.position.y = y
    scene.add(object)
    return object
  }
  function disk(radius, height, y, color) {
    return mesh(new CylinderGeometry(radius, radius, height, 128), color, y)
  }
  disk(2.82, 0.32, -0.45, 0x10233f)
  disk(3.13, 0.2, -0.24, 0x203c63)
  disk(3.14, 0.045, -0.126, 0x53caff)
  disk(3.15, 0.105, -0.0525, 0x123359)
  for (const [radius, tube, color] of [[3.12, 0.035, 0xbadcf8], [2.98, 0.009, 0x7299bf], [2.06, 0.012, 0x497299]]) {
    mesh(new TorusGeometry(radius, tube, 8, 144), color, 0.01).rotation.x = Math.PI / 2
  }
  const lights = Array.from({ length: 10 }, (_, i) => {
    const angle = i * Math.PI / 5
    const base = disk(0.17, 0.06, 0.035, 0x071932)
    base.position.set(2.62 * Math.sin(angle), 0.035, -2.62 * Math.cos(angle))
    const lamp = disk(0.105, 0.04, 0.08, 0x6183a7)
    lamp.position.set(base.position.x, 0.08, base.position.z)
    return lamp
  })
  function draw() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const ratio = height / width
    camera.top = 5 * ratio
    camera.bottom = -camera.top
    camera.position.set(0, 10 * ratio, 10 * Math.sqrt(1 - ratio ** 2))
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    renderer.render(scene, camera)
  }
  function select(value) {
    lights.forEach((lamp, i) => lamp.material.emissive.set(i + 1 === value ? 0x24dfff : 0))
    draw()
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  select(rank)
  const observer = new ResizeObserver(draw)
  observer.observe(canvas)
  canvas.addEventListener('webglcontextrestored', draw)
  return { select, dispose() {
    observer.disconnect()
    canvas.removeEventListener('webglcontextrestored', draw)
    scene.children.filter(child => child.isMesh).forEach(child => {
      child.geometry.dispose()
      child.material.dispose()
    })
    renderer.dispose()
  } }
}
