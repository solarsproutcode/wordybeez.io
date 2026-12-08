import { colorPallete } from "../config";
import { addTextBox, getJson } from "../helpers";

const powerups = {
    stick: {
        x: 30,
        choices: {
            1: {
                title: "Stir the Pot",
                description: "Allow slang terms to count for your run"
            },
            2: {
                title: "Stik tu et",
                description: "Allow phonetic spellings of words"
            },
            3: {
                title: "Double Dip",
                description: "Allow two words combined score for one round"
            },
            4: {
                title: "Comb Over",
                description: "Allow words one letter away from a real word"
            }
        },
        
    },
    flower: {
        x: 90,
        choices: {
            1: {
                title: "Full Bloom",
                description: "Change one of your honeycomb letters permanently"
            },
            2: {
                title: "Pollinate",
                description: "Duplicate three letters for one round"
            },
            3: {
                title: "Nectar of the Gods",
                description: "Choose an additional starting tile"
            },
            4: {
                title: "Drunk on Nectar",
                description: "Choose two additional starting tiles, but have only 15 seconds per round"
            }
        }
    },
    jar: {
        x: 152,
        choices: {
            1: {
                title: "Pot of Gold",
                description: "The banned letter rule doesn't apply for your run"
            },
            2: {    
                title: "Golden Elixir",
                description: "The required letter rule doesn't apply for your run"
            },
            3: {
                title: "Honey Pot Police",
                description: "Choose a letter that you didn't play, to be banned tomorrow",
                disclaimer: "This powerup only activates once per day"
            },
            4: {
                title: "Honeymoon",
                description: "Choose a letter that you played, to be required tomorrow",
                disclaimer: "This powerup only activates once per day"
            }
        }
    },
}
// every powerup's name, which is also its sprite's name
export const POWERUP_NAMES = Object.keys(powerups);

// the powerup picked on the title screen shown on the leaderboard
export let chosenPowerup = null;
// whether the once-a-day jar powerups can be offered (see the daily pot note in server.js)
let dailyPotAvailable = false;
getJson("/api/powerup").then(({ dailyPot }) => {
    dailyPotAvailable = dailyPot;
});

// the three powerups, bobbing. clicking one picks it: it stops bobbing, gets a highlight, and its
// title and description show below. onSelect() is called on each pick. while locked() is true
// (Start was pressed), clicks are ignored so the pick can't change
export function addPowerups(k, { onSelect = () => {}, locked = () => false } = {}) {
    const dailyPowerups = {
        stick: k.randi(1, 5),
        flower: k.randi(1, 5),
        jar: dailyPotAvailable ? k.randi(1, 5) : k.randi(1, 3)
    }
    let selectedItem = null;
    addTextBox(k, "Her majesty requests you choose, before the work can begin", 220, colorPallete.red, colorPallete.white, { width: 100 }, [
        k.outline(2, k.Color.fromHex(colorPallete.white)),
        "selected"
    ]);
    for (const [i, [name, val]] of Object.entries(powerups).entries()) {
        if (!k.getSprite(name)) {
            continue
        }
        const item = k.add([
            k.sprite(name),
            k.pos(val.x, 110),
            k.anchor("center"),
            k.area(),
            k.rotate(0),
            k.timer(),
            k.z(1), // keep powerups on top of the highlight
            name,
            "powerup"
        ]);
        addIdleAnim(k, item, i);
        k.onClick(name, () => {
            if (locked()) return;
            if (selectedItem === item) return; // already selected
            const text = val.choices[dailyPowerups[name]]
            k.destroyAll("selected");
            // the previously selected powerup goes back to bobbing, this one stops
            if (selectedItem) setBobbing(k, selectedItem, true);
            setBobbing(k, item, false);
            selectedItem = item;
            chosenPowerup = { name, title: text.title, description: text.description };
            addHighlight(k, item);
            const title = addTextBox(k, text.title, 180, colorPallete.lightYellow, colorPallete.darkBrown, { size: 16, width: 100 }, ["selected"]);
            // wrap description text
            const description = addTextBox(k, text.description, 0, colorPallete.lightYellow, colorPallete.darkBrown, { width: 100 }, ["selected"])
            // description is always 4 pixels below title
            description.pos.y = title.pos.y + (title.height / 2) + (description.height / 2) + 4
            onSelect();
        })
    }
}

// i = the item's index
function addIdleAnim(k, item, i) {
    item.baseY = item.pos.y;
    item.bobAmount = 1;

    // float 1.5 pixels up and down
    // item is offset by i for randomness
    item.onUpdate(() => {
        item.pos.y = item.baseY + Math.sin(k.time() * 2.5 + i * 2) * 1.5 * item.bobAmount;
    });
}

// changes to either 0 or 1, easing in between
function setBobbing(k, item, on) {
    item.bobTween?.cancel();
    item.bobTween = item.tween(item.bobAmount, on ? 1 : 0, 0.15,
        (v) => item.bobAmount = v, k.easings.easeOutQuad); // easeOutQuad quick first then slow
}

function addHighlight(k, item) {
    const padding = 4;
    const highlight = k.add([
        k.rect(item.width + padding * 2, item.height + padding * 2, { radius: 4 }),
        k.pos(item.pos.x, item.baseY),
        k.anchor("center"),
        k.color(colorPallete.lightYellow),
        k.outline(2, k.Color.fromHex(colorPallete.hazel)),
        k.opacity(0.75),
        k.scale(0),
        k.z(0), // draw layer behind powerups
        k.timer(),
        "selected"
    ]);
    // Pop in
    highlight.tween(0, 1, 0.2, (s) => highlight.scale = k.vec2(s), k.easings.easeOutBack);
    return highlight;
}
