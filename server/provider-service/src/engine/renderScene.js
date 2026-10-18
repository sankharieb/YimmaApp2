async function renderScene(context) {
  const { family } = context;
  if (!family || typeof family.render !== "function") {
    throw new Error("family_render_not_available");
  }
  return family.render(context);
}

module.exports = {
  renderScene,
};
