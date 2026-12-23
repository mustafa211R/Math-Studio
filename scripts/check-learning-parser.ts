import { createLearningLibraryFiles } from '../src/data/learningCatalog';
import { parseMathScript } from '../src/engine/mathScript';

const nodes = createLearningLibraryFiles();
const lessons = nodes.filter((node) => node.type === 'file' && node.language === 'mathstudio' && /\.(ms|math)$/i.test(node.name));
const failures: Array<{ path: string; error: string }> = [];
const byId = new Map(nodes.map((node) => [node.id, node]));
const pathOf = (node: (typeof nodes)[number]): string => {
  const parts = [node.name];
  let parent = node.parentId ? byId.get(node.parentId) : undefined;
  while (parent) {
    parts.unshift(parent.name);
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  return parts.join('/');
};

for (const lesson of lessons) {
  try {
    parseMathScript(lesson.content ?? '');
  } catch (error) {
    failures.push({ path: pathOf(lesson), error: error instanceof Error ? error.message : String(error) });
  }
}

console.log(JSON.stringify({ checked: lessons.length, passed: lessons.length - failures.length, failed: failures.length, failures }, null, 2));
if (failures.length) process.exitCode = 1;
