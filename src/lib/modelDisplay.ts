const GRADIENTS = [
  "from-indigo-500 to-purple-500",
  "from-pink-500 to-rose-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
  "from-sky-500 to-blue-500",
  "from-fuchsia-500 to-pink-500",
  "from-lime-500 to-emerald-500",
  "from-violet-500 to-indigo-500",
];

export function gradientForModel(model: string): string {
  let hash = 0;
  for (let i = 0; i < model.length; i++) {
    hash = (hash * 31 + model.charCodeAt(i)) >>> 0;
  }
  return GRADIENTS[hash % GRADIENTS.length];
}

export function shortModelName(model: string): string {
  const afterSlash = model.includes("/") ? model.split("/")[1] : model;
  return afterSlash;
}

export function providerOf(model: string): string {
  return model.includes("/") ? model.split("/")[0] : "";
}
