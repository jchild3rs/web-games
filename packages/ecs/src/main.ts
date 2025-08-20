export class Entity<
  Components extends Component = any, // allow cowboy if not provided
  Tag extends Components["_tag"] = Components["_tag"],
> {
  constructor(public readonly id: number) {}

  components = new Map<Tag, Components>();

  equals(other: Entity<Components, Tag>) {
    return this.id === other.id;
  }

  hasComponent(tag: Tag) {
    return this.components.has(tag);
  }

  getComponent<T extends Tag>(tag: T) {
    return this.components.get(tag) as Extract<Components, { _tag: T }>;
  }

  addComponent(component: Components) {
    this.components.set(component._tag as Tag, component);
  }

  addComponents(components: Components[]) {
    for (const component of components) {
      this.addComponent(component);
    }
  }

  removeComponent<T extends Tag>(tag: T) {
    this.components.delete(tag);
  }
}

export class EntityManager<
  Components extends Component = any, // allow cowboy if not provided
> {
  nextId = 0;

  entities = new Map<number, Entity<Components>>();

  createEntity(components?: Components[]) {
    this.nextId++;
    const entity = new Entity<Components>(this.nextId);

    if (components) {
      entity.addComponents(components);
    }

    this.entities.set(this.nextId, entity);

    return entity;
  }

  removeEntity(id: number) {
    this.entities.delete(id);
  }

  getEntity(id: number) {
    return this.entities.get(id);
  }

  getEntitiesWithComponents(types: Components["_tag"][]) {
    const matches: Entity<Components>[] = [];
    for (const entity of this.entities.values()) {
      if (types.some((type) => entity.hasComponent(type))) {
        matches.push(entity);
      }
    }

    return matches;
  }

  getEntitiesWithOnlyComponents(types: Components["_tag"][]) {
    const matches: Entity<Components>[] = [];
    for (const entity of this.entities.values()) {
      if (types.every((type) => entity.hasComponent(type))) {
        matches.push(entity);
      }
    }

    return matches;
  }
}

export interface Component {
  readonly _tag: string;
}

export interface System<Delta = unknown> {
  setup?(): void;
  update?(delta: Delta): void;
  cleanup?(): void;
}

export interface Command {
  execute(...args: any[]): void;
}
