function buildSceneGraph(layerFactories) {
  return layerFactories.map((factory, index) => ({
    id: factory.id || `layer_${index}`,
    zIndex: Number(factory.zIndex ?? index),
    render: factory.render,
  })).sort((a, b) => a.zIndex - b.zIndex);
}

function renderSceneGraph(graph, context) {
  return graph
    .map((layer) => {
      const input = typeof layer.render === "function" ? layer.render(context) : "";
      if (!input) return null;
      return { input: Buffer.from(input) };
    })
    .filter(Boolean);
}

module.exports = {
  buildSceneGraph,
  renderSceneGraph,
};
