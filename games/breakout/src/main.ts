import { type Component, type System, EntityManager, Command } from "@repo/ecs";
import {
  Application,
  Container,
  FederatedPointerEvent,
  Graphics,
  Rectangle,
  Text,
  Ticker,
} from "pixi.js";

const stageWidth = window.innerWidth;
const stageHeight = window.innerHeight;
const bricksPerRow = 10;
const brickWidth = stageWidth / bricksPerRow;
const brickHeight = 40;

const paddleWidth = brickWidth * 1.75;
const paddleHeight = 40;

const hudHeight = 80;
const gameHeight = stageHeight - hudHeight;

class Paddle implements Component {
  readonly _tag = "paddle";

  constructor(
    public x: number,
    public y: number,
    public width: number,
    public height: number,
  ) {}
}

class Ball implements Component {
  readonly _tag = "ball";

  public speedX = 5;
  public speedY = 5;
  public directionX = 1;
  public directionY = 1;
  public angle = 0;
  public dirty = false;

  constructor(
    public x: number,
    public y: number,
    public radius: number,
  ) {}
}

class Brick implements Component {
  readonly _tag = "brick";

  public destructed = false;

  constructor(
    public x: number,
    public y: number,
    public width: number,
    public height: number,
    public color: string | number,
  ) {}
}

type Components = Paddle | Ball | Brick;

class TogglePausePlayCommand implements Command {
  constructor(private readonly state: GameState) {}

  execute() {
    this.state.paused = !this.state.paused;
  }
}

class PaddleMovementCommand implements Command {
  constructor(
    private readonly direction: "left" | "right",
    private readonly entityManager: EntityManager<Components>,
  ) {}

  execute() {
    const entities = this.entityManager.getEntitiesWithComponents(["paddle"]);

    for (const entity of entities) {
      const paddle = entity.getComponent("paddle");

      if (this.direction === "left") {
        paddle.x -= 10;
      } else {
        paddle.x += 10;
      }

      paddle.x = Math.max(0, Math.min(paddle.x, stageWidth - paddleWidth));
    }
  }
}

class InputSystem implements System<Ticker> {
  private keysPressed = new Set<string>();
  private keyJustPressed: Record<string, boolean> = {};
  private commands = new Map<string, Command>();

  constructor(
    private readonly state: GameState,
    private readonly entityManager: EntityManager<Components>,
  ) {}

  handleKeyDown = (event: KeyboardEvent) => {
    if (!this.keysPressed.has(event.key)) {
      this.keyJustPressed[event.key] = true;
    }

    this.keysPressed.add(event.key);
  };

  handleKeyUp = (event: KeyboardEvent) => {
    this.keysPressed.delete(event.key);
  };

  setup() {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);

    this.commands.set(" ", new TogglePausePlayCommand(this.state));
    this.commands.set(
      "ArrowLeft",
      new PaddleMovementCommand("left", this.entityManager),
    );
    this.commands.set(
      "ArrowRight",
      new PaddleMovementCommand("right", this.entityManager),
    );
  }

  cleanup() {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
  }

  update() {
    for (const [key, commandFactory] of this.commands) {
      if (this.keysPressed.has(key)) {
        if (key === " ") {
          if (this.keyJustPressed[" "]) {
            commandFactory.execute();
            this.keyJustPressed[" "] = false;
          }
        } else {
          commandFactory.execute();
        }
      }
    }
  }
}

class PaddleMouseMovementSystem implements System<Ticker> {
  private paddleX = 0;
  private stop = false;

  constructor(
    private readonly stage: Container<any>,
    private readonly entityManager: EntityManager<Components>,
  ) {}

  handlePointerMove = (event: FederatedPointerEvent) => {
    this.stop = false;

    this.paddleX = Math.max(
      0,
      Math.min(
        event.global.x - paddleWidth / 2,
        this.stage.width - paddleWidth,
      ),
    );
  };

  setup() {
    this.stage.on("pointermove", this.handlePointerMove);

    window.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        this.stop = true;
      }
    });

    this.stage.on("pointerup", (event) => {
      if (this.stop) {
        this.paddleX = event.global.x - paddleWidth / 2;
      }
    });
  }

  cleanup() {
    this.stage.off("pointermove", this.handlePointerMove);
  }

  update() {
    if (this.stop) return;

    const entities = this.entityManager.getEntitiesWithOnlyComponents([
      "paddle",
    ]);

    for (const entity of entities) {
      const paddle = entity.getComponent("paddle");
      paddle.x = this.paddleX;
    }
  }
}

class BallMovementSystem implements System<Ticker> {
  ballX = 0;

  constructor(
    private readonly state: GameState,
    private readonly stage: Container<any>,
    private readonly entityManager: EntityManager<Components>,
  ) {}

  handlePointerMove = (event: FederatedPointerEvent) => {
    this.ballX = event.global.x;
  };

  setup() {
    this.stage.on("pointermove", this.handlePointerMove);
  }

  cleanup() {
    this.stage.off("pointermove", this.handlePointerMove);
  }

  update(ticker: Ticker) {
    const ballEntity = this.entityManager.getEntitiesWithComponents(["ball"]);

    for (const entity of ballEntity) {
      const ball = entity.getComponent("ball");
      const brickEntities = this.entityManager.getEntitiesWithOnlyComponents([
        "brick",
      ]);
      const paddleEntity = this.entityManager.getEntitiesWithComponents([
        "paddle",
      ])[0];
      const paddleRectComp = paddleEntity.getComponent("paddle");
      const paddleRect = new Rectangle(
        paddleRectComp.x,
        paddleRectComp.y,
        paddleRectComp.width,
        paddleRectComp.height,
      );
      const ballRect = new Rectangle(ball.x, ball.y, ball.radius, ball.radius);

      if (!ballEntity || !paddleEntity) return;

      if (this.state.paused) {
        if (!ball.dirty) {
          ball.x = paddleRect.x + paddleRect.width / 2;
        }
        return;
      }
      ball.dirty = true;

      const brickRectangles = brickEntities
        .map((entity) => entity.getComponent("brick"))
        .map((rect) => new Rectangle(rect.x, rect.y, rect.width, rect.height));

      const brickIndex = brickRectangles.findIndex((rect) =>
        rect.intersects(ballRect),
      );

      const isBrickHit = brickIndex !== -1;

      if (isBrickHit) {
        const brickRect = brickRectangles[brickIndex];
        const brickLeftEdge = brickRect.x;
        const brickRightEdge = brickRect.x + brickRect.width;
        const brickTopEdge = brickRect.y + brickRect.height;

        const hitBottomSideOfBrick =
          ballRect.y + ballRect.height > brickTopEdge;
        const hitLeftSideOfBrick = ballRect.x < brickLeftEdge;
        const hitRightSideOfBrick =
          ballRect.x + ballRect.width > brickRightEdge;
        const hitTopSideOfBrick = ballRect.y < brickTopEdge;

        if (hitLeftSideOfBrick) {
          ball.directionX = -1;
        } else if (hitRightSideOfBrick) {
          ball.directionX = 1;
        } else if (hitBottomSideOfBrick) {
          ball.directionY = -1;
        } else if (hitTopSideOfBrick) {
          ball.directionY = 1;
        }

        brickEntities[brickIndex].getComponent("brick").destructed = true;
        this.state.score++;
      }

      const isPaddleHit =
        ball.x > paddleRect.x &&
        ball.x < paddleRect.x + paddleRect.width &&
        ball.y >= paddleRect.y &&
        ball.y < paddleRect.y + paddleRect.height;

      if (isPaddleHit) {
        ball.angle = paddleRect.x + paddleRect.width / 2 - ball.x;
        ball.directionY = ball.directionY === -1 ? 1 : -1;
        ball.directionX = ball.angle > 0 ? -1 : 1;
      } else if (ball.x === this.stage.width - ball.radius) {
        ball.directionX = -1;
      } else if (ball.x === ball.radius) {
        ball.directionX = 1;
      }

      const isBallOffScreen = ball.y > stageHeight - ball.radius;

      if (isBallOffScreen) {
        this.state.lives--;
        ball.y = stageHeight - 100 - ball.radius;
        this.state.paused = true;
        ball.dirty = false;
        return;
      }

      const isHittingRightScreenEdge = ball.x > stageWidth - ball.radius;
      const isHittingLeftScreenEdge = ball.x <= ball.radius;

      if (isHittingLeftScreenEdge) {
        ball.directionX = 1;
      }

      if (isHittingRightScreenEdge) {
        ball.directionX = -1;
      }

      if (ball.directionX === 1) {
        console.log(ticker.speed);
        ball.x += ball.speedX * ticker.speed;
      } else if (ball.directionX === -1) {
        ball.x -= ball.speedX * ticker.speed;
      }

      if (ball.directionY === 1) {
        ball.y -= ball.speedY * ticker.speed;
      } else {
        ball.y += ball.speedY * ticker.speed;
      }
    }
  }
}

class RenderSystem implements System<Ticker> {
  constructor(
    private readonly stage: Container<any>,
    private readonly entityManager: EntityManager<Components>,
  ) {}

  update() {
    const entities = this.entityManager.getEntitiesWithComponents([
      "ball",
      "brick",
      "paddle",
    ]);

    for (const entity of entities) {
      const rectangle =
        entity.getComponent("brick") || entity.getComponent("paddle");
      const circle = entity.getComponent("ball");

      let graphic;
      if (rectangle) {
        graphic = this.stage.getChildByLabel(`rect-${entity.id}`);

        if (graphic) {
          graphic.position.set(rectangle.x, rectangle.y);
          graphic.width = rectangle.width;
          graphic.height = rectangle.height;
        }
      } else if (circle) {
        graphic = this.stage.getChildByLabel(`circle-${entity.id}`);

        if (graphic) {
          graphic.position.set(circle.x, circle.y);
          graphic.width = circle.radius * 2;
          graphic.height = circle.radius * 2;
        }
      }

      if (rectangle?.destructed) {
        graphic?.destroy();
        this.stage.removeChild(graphic);
        this.entityManager.removeEntity(entity.id);
      }
    }
  }

  setup() {
    const entities = this.entityManager.getEntitiesWithComponents([
      "ball",
      "brick",
      "paddle",
    ]);

    for (const entity of entities) {
      const rectangle =
        entity.getComponent("brick") || entity.getComponent("paddle");
      const circle = entity.getComponent("ball");
      let color =
        entity.getComponent("brick")?.color ?? generateRandomHexColor();

      let graphic;
      if (rectangle) {
        graphic = new Graphics({ label: `rect-${entity.id}` })
          .rect(0, 0, rectangle.width, rectangle.height)
          .fill(color);

        if (rectangle._tag === "brick") {
          graphic.stroke({
            width: 2,
            color: 0x000000,
          });
        }
      } else if (circle) {
        graphic = new Graphics({ label: `circle-${entity.id}` })
          .circle(0, 0, circle.radius)
          .fill(color);
      }

      this.stage.addChild(graphic);
    }
  }
}

class HUDSystem implements System<Ticker> {
  constructor(
    private readonly state: GameState,
    private readonly stage: Container<any>,
  ) {}

  setup() {
    const container = new Container({ label: "hud" });
    this.stage.addChild(container);

    const graphic = new Graphics()
      .rect(0, 0, stageWidth, hudHeight)
      .fill(0x000000);
    container.addChild(graphic);

    const scoreText = new Text({
      label: "score",
      text: `SCORE\n${this.state.score}`,
      style: {
        fontFamily: "Arial",
        fontSize: 24,
        fill: "white",
        align: "center",
      },
    });
    container.addChild(scoreText);

    const livesText = new Text({
      label: "lives",
      text: `LIVES\n${this.state.lives}`,
      style: {
        fontFamily: "Arial",
        fontSize: 24,
        fill: "white",
        align: "center",
      },
      position: {
        x: 150,
        y: 0,
      },
    });
    container.addChild(livesText);
  }

  update() {
    const container = this.stage.getChildByLabel("hud") as Container<any>;
    if (!container) return;

    const scoreText = container.getChildByLabel("score") as Text;
    if (!scoreText) return;

    scoreText.text = `SCORE\n${this.state.score}`;

    const livesText = container.getChildByLabel("lives") as Text;
    if (!livesText) return;
    livesText.text = `LIVES\n${this.state.lives}`;

    if (this.state.lives === 0) {
      this.state.paused = true;
    }
  }
}

function generateRandomHexColor() {
  // Generate a random number between 0 and 16777215 (FFFFFF in hexadecimal)
  let randomNumber = Math.floor(Math.random() * 16777215);

  // Convert the number to a hexadecimal string
  let hexColor = randomNumber.toString(16);

  // Pad the string with leading zeros if it's less than 6 characters long
  // This ensures a full 6-digit hexadecimal color code
  hexColor = hexColor.padStart(6, "0");

  // Prepend '#' to create a valid hexadecimal color code
  return `#${hexColor}`;
}

class GameState {
  score = 0;
  lives = 3;
  paused = true;
}

async function Breakout() {
  const app = new Application();
  await app.init({
    width: stageWidth,
    height: stageHeight,
    eventMode: "static",
    antialias: true,
    autoDensity: true,
    resizeTo: window,
    resolution: window.devicePixelRatio,
  });

  // @ts-expect-error - window not typed / for dev tools
  window.__PIXI_APP__ = app;

  document.body.appendChild(app.canvas);
  app.canvas.style.cursor = "move";

  const entityManager = new EntityManager<Components>();
  const gameState = new GameState();

  const gameContainer = app.stage.addChild(
    new Container({
      label: "game",
      eventMode: "static",
      boundsArea: new Rectangle(0, 0, stageWidth, stageHeight - hudHeight),
    }),
  );

  gameContainer.position.set(0, hudHeight);
  gameContainer.addChild(
    new Graphics()
      .rect(0, 0, stageWidth, stageHeight - 200)
      .fill("transparent"),
  );

  const systems: System[] = [
    new RenderSystem(gameContainer, entityManager),
    new PaddleMouseMovementSystem(gameContainer, entityManager),
    new InputSystem(gameState, entityManager),
    new BallMovementSystem(gameState, gameContainer, entityManager),
    new HUDSystem(gameState, app.stage),
  ];

  for (let row = 0; row < 10; row++) {
    const rowColor = generateRandomHexColor();
    for (let col = 0; col < 10; col++) {
      const x = col * brickWidth;
      const y = row * brickHeight;

      entityManager.createEntity([
        new Brick(x, y, brickWidth, brickHeight, rowColor),
      ]);
    }
  }

  // create paddle
  entityManager.createEntity([
    new Paddle(100, gameHeight - 100, paddleWidth, paddleHeight),
  ]);

  // create ball
  entityManager.createEntity([new Ball(150, gameHeight - 100 - 10, 10)]);

  app.ticker.addOnce(() => {
    for (const system of systems) {
      system.setup?.();
    }
  });

  app.ticker.add((ticker) => {
    for (const system of systems) {
      system.update?.(ticker);
    }
  });

  window.addEventListener("beforeunload", () => {
    for (const system of systems) {
      system.cleanup?.();
    }
  });
}

void Breakout();
