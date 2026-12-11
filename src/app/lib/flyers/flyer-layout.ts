export type PhotoArea = {
  x: number;
  y: number;
  width: number;
  height: number;
  shape: "circle" | "rectangle";
  zoom?: number;
  focusX?: number;
  focusY?: number;
};

export type TextArea = {
  x: number;
  y: number;
  width: number;
  fontSize: number;
  color: string;
  font?: "modern" | "royal" | "bold";
  outlineColor?: string;
  outlineWidth?: number;
  shadow?: boolean;
};

export type FlyerLayout = {
  photoOne: PhotoArea;
  photoTwo: PhotoArea;
  usernameOne: TextArea;
  usernameTwo: TextArea;
  date: TextArea;
  time: TextArea;
};

export const defaultFlyerLayout: FlyerLayout = {
  photoOne: {
    x: 100, y: 390,
    width: 330, height: 330,
    shape: "circle"
  },
  photoTwo: {
    x: 650, y: 390,
    width: 330, height: 330,
    shape: "circle"
  },
  usernameOne: {
    x: 65, y: 785, width: 400,
    fontSize: 34, color: "#FFF0B8"
  },
  usernameTwo: {
    x: 615, y: 785, width: 400,
    fontSize: 34, color: "#FFF0B8"
  },
  date: {
    x: 90, y: 910, width: 420,
    fontSize: 30, color: "#FFF0B8"
  },
  time: {
    x: 570, y: 910, width: 420,
    fontSize: 34, color: "#FFF0B8"
  }
};


export const flyerLayerKeys = [
  "photoOne",
  "photoTwo",
  "usernameOne",
  "usernameTwo",
  "date",
  "time"
] as const;

export type FlyerLayerKey = typeof flyerLayerKeys[number];

export function validateFlyerLayout(value: unknown): FlyerLayout {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid flyer layout.");
  }

  const source = value as Record<string, unknown>;

  function integer(value: unknown, min: number, max: number) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    ) {
      throw new Error("Flyer layer is outside the canvas.");
    }

    return Math.round(value);
  }

  const result = structuredClone(defaultFlyerLayout);

  for (const key of flyerLayerKeys) {
    const raw = source[key];

    if (!raw || typeof raw !== "object") {
      throw new Error("Missing flyer layer.");
    }

    const layer = raw as Record<string, unknown>;
    const x = integer(layer.x, 0, 1079);
    const width = integer(layer.width, 20, 1080 - x);

    if (key === "photoOne" || key === "photoTwo") {
      const y = integer(layer.y, 0, 1079);
      const height = integer(layer.height, 20, 1080 - y);

      if (
        layer.shape !== "circle" &&
        layer.shape !== "rectangle"
      ) {
        throw new Error("Invalid photo shape.");
      }

      result[key] = {
        x, y, width, height,
        shape: layer.shape,
        zoom: layer.zoom === undefined
          ? 100 : integer(layer.zoom, 100, 300),
        focusX: layer.focusX === undefined
          ? 50 : integer(layer.focusX, 0, 100),
        focusY: layer.focusY === undefined
          ? 50 : integer(layer.focusY, 0, 100)
      };
    } else {
      const y = integer(layer.y, 0, 1080);
      const fontSize = integer(layer.fontSize, 8, 180);

      if (
        typeof layer.color !== "string" ||
        !/^#[0-9a-fA-F]{6}$/.test(layer.color)
      ) {
        throw new Error("Invalid text color.");
      }

      result[key] = {
        x, y, width, fontSize,
        color: layer.color,
        font: layer.font === "royal" || layer.font === "bold"
          ? layer.font : "modern",
        outlineColor:
          typeof layer.outlineColor === "string" &&
          /^#[0-9a-fA-F]{6}$/.test(layer.outlineColor)
            ? layer.outlineColor : "#16091E",
        outlineWidth: layer.outlineWidth === undefined
          ? 1 : integer(layer.outlineWidth, 0, 8),
        shadow: layer.shadow === true
      };
    }
  }

  return result;
}
