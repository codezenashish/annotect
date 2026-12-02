import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const changelogPath = fileURLToPath(new URL("../../CHANGELOG.md", import.meta.url));
const versionOrder = new Intl.Collator("en", { numeric: true });
const releaseHeading = /^\[?(?<version>v?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)\]?(?:\s+[-–—]\s+(?<date>\d{4}-\d{2}-\d{2}))?$/i;

function element(tagName, properties, children) {
  return { type: "element", tagName, properties, children };
}

function textContent(node) {
  return node.type === "text" ? node.value : (node.children ?? []).map(textContent).join("");
}

export default function changelogLayout() {
  return (tree, file) => {
    if (!file.path || resolve(file.path) !== changelogPath) return;

    const introduction = [];
    const releases = [];
    let currentRelease;

    for (const node of tree.children) {
      if (node.type === "element" && node.tagName === "h2") {
        const label = textContent(node).trim();
        const { version, date } = releaseHeading.exec(label)?.groups ?? {};
        const unreleased = /^\[?unreleased\]?$/i.test(label);
        const id = unreleased ? "unreleased" : version ?? node.properties.id;
        const heading = element("h2", { id }, [
          element("a", { href: `#${id}` }, [{ type: "text", value: unreleased ? "Unreleased" : version ?? label }]),
        ]);
        const metadata = [heading];
        if (date) {
          metadata.push(element("time", { dateTime: date }, [{ type: "text", value: date }]));
        }

        const content = [];
        currentRelease = {
          date,
          version: version?.replace(/^v/i, ""),
          unreleased,
          content,
          section: element("section", { className: ["changelog-release"], ariaLabelledBy: id }, [
            element("header", { className: ["changelog-release-heading"] }, metadata),
            element("div", { className: ["changelog-release-content"] }, content),
          ]),
        };
        releases.push(currentRelease);
      } else {
        (currentRelease?.content ?? introduction).push(node);
      }
    }

    releases.sort((first, second) => Number(second.unreleased) - Number(first.unreleased)
      || (second.date ?? "").localeCompare(first.date ?? "")
      || versionOrder.compare(second.version ?? "", first.version ?? ""));
    tree.children = [...introduction, ...releases.map(({ section }) => section)];
  };
}
