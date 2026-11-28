export interface Controller {
  id: string;
  name: string;
  portPixelCapacity: number;
  ports: number;
  maxPixels: number;
  price?: number;
}

export const DEFAULT_PORT_PIXEL_CAPACITY = 650_000;
export const CONTROLLERS_STORAGE_KEY = "ledview_controllers_v1";

export const DEFAULT_CONTROLLERS: Controller[] = [
  {
    id: "ctrl-4p",
    name: "Compact 4-Port Sender",
    portPixelCapacity: DEFAULT_PORT_PIXEL_CAPACITY,
    ports: 4,
    maxPixels: 2_600_000,
  },
  {
    id: "ctrl-8p",
    name: "Pro 8-Port Processor",
    portPixelCapacity: DEFAULT_PORT_PIXEL_CAPACITY,
    ports: 8,
    maxPixels: 5_200_000,
  },
  {
    id: "ctrl-16p",
    name: "4K 16-Port Processor",
    portPixelCapacity: DEFAULT_PORT_PIXEL_CAPACITY,
    ports: 16,
    maxPixels: 10_400_000,
  },
  {
    id: "ctrl-20p",
    name: "4K+ 20-Port Processor",
    portPixelCapacity: DEFAULT_PORT_PIXEL_CAPACITY,
    ports: 20,
    maxPixels: 13_000_000,
  },
  {
    id: "ctrl-40p",
    name: "8K 40-Port Master Processor",
    portPixelCapacity: DEFAULT_PORT_PIXEL_CAPACITY,
    ports: 40,
    maxPixels: 26_000_000,
  },
];

export function loadControllers(): Controller[] {
  if (typeof window === "undefined") return DEFAULT_CONTROLLERS;
  try {
    const raw = window.localStorage.getItem(CONTROLLERS_STORAGE_KEY);
    if (!raw) return DEFAULT_CONTROLLERS;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CONTROLLERS;
    return parsed as Controller[];
  } catch {
    return DEFAULT_CONTROLLERS;
  }
}

export function saveControllers(controllers: Controller[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONTROLLERS_STORAGE_KEY, JSON.stringify(controllers));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ControllerAllocation {
  portsNeeded: number;
  portPixelCapacity: number;
  controller: Controller;
  controllersCount: number;
  receivingCardsCount: number;
}

export function allocateControllers(
  totalPixels: number,
  cabinetCount: number,
  controllers: Controller[] = DEFAULT_CONTROLLERS,
  portPixelCapacityOverride?: number
): ControllerAllocation {
  const safeCapacity =
    portPixelCapacityOverride && portPixelCapacityOverride > 0
      ? portPixelCapacityOverride
      : controllers[0]?.portPixelCapacity || DEFAULT_PORT_PIXEL_CAPACITY;

  const portsNeeded = Math.max(1, Math.ceil(totalPixels / safeCapacity));

  const sorted = [...controllers].sort((a, b) => a.ports - b.ports);
  // Find smallest single controller that covers both portsNeeded and totalPixels
  const singleFit = sorted.find(
    (c) => c.ports >= portsNeeded && c.maxPixels >= totalPixels
  );

  if (singleFit) {
    return {
      portsNeeded,
      portPixelCapacity: safeCapacity,
      controller: singleFit,
      controllersCount: 1,
      receivingCardsCount: cabinetCount,
    };
  }

  // Otherwise use multiple units of the largest controller
  const largest = sorted[sorted.length - 1] ?? DEFAULT_CONTROLLERS[DEFAULT_CONTROLLERS.length - 1];
  const byPorts = Math.ceil(portsNeeded / Math.max(1, largest.ports));
  const byPixels = Math.ceil(totalPixels / Math.max(1, largest.maxPixels));
  const controllersCount = Math.max(1, byPorts, byPixels);

  return {
    portsNeeded,
    portPixelCapacity: safeCapacity,
    controller: largest,
    controllersCount,
    receivingCardsCount: cabinetCount,
  };
}
