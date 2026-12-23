function adjustVH_VW() {
    document.body.style.transform = "";
    document.body.style.zoom = "";
    document.documentElement.style.setProperty("--vh", `${window.innerHeight}px`);
    document.documentElement.style.setProperty("--vw", `${window.innerWidth}px`);
}
window.addEventListener("resize", adjustVH_VW);
window.addEventListener("load", adjustVH_VW);