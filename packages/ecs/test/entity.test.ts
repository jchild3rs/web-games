import { describe, it, expect } from "vitest";
import { Component, Entity, EntityManager } from "../src/main";

class SomeComponent implements Component {
  readonly _tag = "some-component";
}

class AnotherComponent implements Component {
  readonly _tag = "another-component";
}

type Components = SomeComponent | AnotherComponent;

describe("Entity", () => {
  it("has type safe component operations", () => {
    const entity = new Entity<Components>(1);

    entity.addComponent(new SomeComponent());
    expect(entity.components.size).toBe(1);

    const someComponent = entity.getComponent("some-component");
    expect(someComponent).toBeInstanceOf(SomeComponent);
  });

  it("can add multiple components at once", () => {
    const entity = new Entity<Components>(1);
    const components = [new SomeComponent(), new AnotherComponent()];
    entity.addComponents(components);

    expect(entity.components.size).toBe(2);
  });

  it("can remove components", () => {
    const entity = new Entity<Components>(1);
    const components = [new SomeComponent(), new AnotherComponent()];
    entity.addComponents(components);
    entity.removeComponent("some-component");
    expect(entity.components.size).toBe(1);
    entity.removeComponent("another-component");
    expect(entity.components.size).toBe(0);
  });

  it("can check whether entity has a component", () => {
    const entity = new Entity<Components>(1);
    const components = [new SomeComponent(), new AnotherComponent()];
    entity.addComponents(components);

    expect(entity.hasComponent("another-component")).toBeTruthy();
    expect(entity.hasComponent("some-component")).toBeTruthy();
  });

  it("returns nothing if you bypass the type system", () => {
    const entity = new Entity<Components>(1);
    const components = [new SomeComponent(), new AnotherComponent()];
    entity.addComponents(components);

    // @ts-expect-error
    expect(entity.getComponent("doesnt-exist")).toBeUndefined();
  });
});

describe("Entity Manager", () => {
  it("can create entities", () => {
    const entityManager = new EntityManager<Components>();
    entityManager.createEntity([new SomeComponent(), new AnotherComponent()]);
    entityManager.createEntity([new SomeComponent()]);

    expect(entityManager.entities.size).toBe(2);
  });

  it("can remove entities", () => {
    const entityManager = new EntityManager<Components>();
    const entity = entityManager.createEntity([
      new SomeComponent(),
      new AnotherComponent(),
    ]);

    expect(entityManager.entities.size).toBe(1);

    entityManager.removeEntity(entity.id);

    expect(entityManager.entities.size).toBe(0);
  });

  it("can get entities", () => {
    const entityManager = new EntityManager<Components>();
    const entity = entityManager.createEntity([
      new SomeComponent(),
      new AnotherComponent(),
    ]);

    const byId = entityManager.getEntity(1);

    expect(entity.equals(byId)).toBe(true);
  });

  it("can query by components", () => {
    const entityManager = new EntityManager<Components>();
    entityManager.createEntity([new SomeComponent(), new AnotherComponent()]);
    entityManager.createEntity([new SomeComponent()]);

    expect(entityManager.entities.size).toBe(2);

    expect(
      entityManager.getEntitiesWithComponents(["another-component"]).length,
    ).toBe(1);
    expect(
      entityManager.getEntitiesWithComponents(["some-component"]).length,
    ).toBe(2);
  });
});
