// IMPORTING PLOT & D3
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";




// SCROLLAMA SHARED STATE VARIABLES
let activeStep = "none";
let interactive = false;
let tDuration = 400;




// DRAWING DOTTED LINE AT TOP
const line = document.createElement("div");
line.className = "connector-line";
document.body.append(line);

function drawLine() {
    const sub = document.querySelector(".heading_subtitle").getBoundingClientRect();
    const box = document.querySelector("#typicalsupplychain").getBoundingClientRect();

    const x  = sub.right-2 + window.scrollX;
    const y1 = sub.bottom + window.scrollY;
    const y2 = box.top + window.scrollY;

    line.style.left   = x + "px";
    line.style.top    = y1 + "px";
    line.style.height = (y2 - y1) + "px";
}

drawLine();
window.addEventListener("resize", drawLine);
window.addEventListener("load", drawLine); 




// IMPORTING DATA FOR CHARTS
const food_split = await d3.json("food-split-cleaned.json");

// CLEANING DATA FOR BAR CHART
const food_split_bar = Object.keys(food_split[0])
    .filter(c => c !== "entity" && c !== "type" && c !== "TOTAL")
    .flatMap(segment =>
      food_split.map(d => ({ entity: d.entity, segment, emissions: d[segment] }))
    );

// CLEANING DATA FOR CIRCLE PLOT
const food_split_circle = food_split
    .filter(d => d.type != null);

// IMPORTING COLOR MAPPING DATA
const color_dict = await d3.json("color-dict.json");

// CALCULATING AVERAGES FOR WALK-THROUGH PLOTS
const segments = Object.keys(food_split[0])
    .filter(c => !["entity", "type", "TOTAL"].includes(c));
function groupBarData(types) {
    const members = food_split_circle.filter(d => types.includes(d.type));
    return segments.map(segment => ({
        entity: types.join(","),
        segment,
        emissions: d3.mean(members, d => d[segment]) ?? 0
    }));
}




// SETTING UP BAR CHART
function renderbarchart(hover_entity, data=null, fill="white") {

    // FILLING BY TYPE FOR HOVER
    if (interactive) {
        var fill = hover_entity == "ALL" ? "white" : color_dict[food_split.find(d=> d.entity===hover_entity)?.type];
    }

    // DATA FILTERED TO HOVERED CIRCLE
    lastBarArgs = [hover_entity, data, fill];
    const selected_split = data ?? food_split_bar.filter(d => d.entity === hover_entity);

    // SET UP
    const width = document.documentElement.clientWidth * 0.8;
    const height = 100;
    const total = d3.sum(selected_split, d => d.emissions);
    const marginleft = 20
    const marginright = 20
    const margintop = 10
    const marginbottom = 30;
    const fontsize = 14;

    // SPACING OUT SEGMENTS
    const minpx = 28;
    const minvalue = (minpx / width) * total;
    const inset = 10

    // HANDLING LABEL OVERLAP
    const bars = selected_split.map(d => ({
      ...d,
      display: Math.max(d.emissions, minvalue)
    }));
    const rowheight = 30;
    const labelgap = 6;
    const totaldisplay = d3.sum(bars, d => d.display);
    const pxperunit = (width - marginleft - marginright) / totaldisplay;

    const visible = bars.filter(d => d.display > 0);
    const forcedCount = 3;
    const forcedStart = visible.length - forcedCount;

    let cum = 0;
    let prevlane = 0;
    let cascading = false;
    let maxLane = 0;                 
    const laneranges = [];

    // BUMPING DOWN LABELS IF THEY OVERLAP (ALWAYS BUMPING LAST 3)
    const firstTextWidth = visible[0].segment.length * fontsize * 0.5;
    const firstBlockPx = visible[0].display * pxperunit;
    const dropFirst = visible.length > 1 && firstTextWidth + labelgap > firstBlockPx;

    const labels = visible.map((d, i) => {
        const startpx = marginleft + cum * pxperunit + inset;
        const x1 = cum;
        cum += d.display;
        const endpx = marginleft + cum * pxperunit - inset;

        const align = i < 2 ? "start" : "end";
        let lane;
        let forced = false;

        if (i >= forcedStart) {
            forced = true;
            lane = maxLane + 1 + (i - forcedStart);
        } else {
            const textwidth = d.segment.length * fontsize * 0.5;
            const left = align === "start" ? startpx : startpx - textwidth;
            const right = align === "start" ? startpx + textwidth : startpx;
            const minlane = cascading ? prevlane + 1 : 0;

            if (i === 0 && dropFirst) {
                lane = 1;
                laneranges[0] ??= [];
            } else {
                lane = laneranges.findIndex((ranges, idx) =>
                    idx >= minlane &&
                    ranges.every(([l, r]) => right + labelgap <= l || left >= r + labelgap)
                );
                if (lane === -1) lane = Math.max(laneranges.length, minlane);
            }
            (laneranges[lane] ??= []).push([left, right]);
        
            if (i >= 2 && lane > 0) cascading = true;
            prevlane = lane;
            maxLane = Math.max(maxLane, lane);
        }

        return { ...d, lane, align, startpx: forced ? endpx : startpx, x1: forced ? cum - (2 * inset) / pxperunit : x1 };
    });

    const lanes = [...new Set(labels.map(d => d.lane))];

    // DRAWING BAR CHART
    const barchart = Plot.plot({
        width,
        height,
        marginLeft: marginleft,
        marginRight: marginright,
        marginTop: margintop,
        marginBottom: marginbottom,
        axis: null,
        marks: [
            Plot.barX(bars, {
                y: "entity",
                x: "display",
                fill: fill,
                stroke: "black",
                strokeWidth: 2,
                insetLeft: inset,
                insetRight: inset
            }),
            Plot.text(bars.slice(0, -1), Plot.stackX2({
                y: "entity",
                x: "display",
                text: () => "\u2192",
                fontFamily: "Noto Sans Symbols 2",
                fontSize: 16
            })),
            ...lanes.map(lane =>
                ["start", "end"].map(align =>
                    Plot.text(labels.filter(d => d.lane === lane && d.align === align), {
                        x: "x1",
                        text: "segment",
                        textAnchor: align,
                        frameAnchor: "bottom",
                        lineAnchor: "top",
                        dx: align === "start" ? inset+3 : inset-3,
                        dy: 10 + lane * rowheight,
                        fontSize: fontsize,
                        fontFamily: "Libre Caslon Text"
                    })
                )
            )
        ]
    });

    const rect = barchart.querySelector("rect");
    const barbottom = +rect.getAttribute("y") + +rect.getAttribute("height");
    d3.select(barchart)
        .selectAll("line.connector")
        .data(labels.filter(d => d.lane > 0))
        .join("line")
        .attr("class", "connector")
        .attr("x1", d => d.startpx)
        .attr("x2", d => d.startpx)
        .attr("y1", barbottom)
        .attr("y2", d => barbottom + d.lane * rowheight + margintop + 17)
        .attr("stroke", "black")
        .attr("stroke-dasharray", "0,4")
        .attr("stroke-linecap", "round")
        .attr("stroke-width", 1.5);

    barchart.style.overflow = "visible";        
    document.querySelector("#barchart").replaceChildren(barchart);
}




// SETTING UP CIRCLE PLOT
function rendercircleplot() {
    
    // DRAWING CIRCLE PLOT
    const circleplot = Plot.plot({
        height: 500,
        width: document.documentElement.clientWidth * 0.8,
        x: {
            line: true,
            ticks: false,
            label: null
        },
        style: { fontSize: "18px" },
        marks: [
            Plot.dotX(food_split_circle, Plot.dodgeY({
                x: "TOTAL",
                fill: "white",
                stroke: "black",
                strokeWidth: 2,
                anchor: "middle",
                r: 11
            })),
            Plot.text(["\u2190 lower emissions"], {
                frameAnchor: "bottom-left",
                lineAnchor: "top",
                dy: 15,
                fontWeight: "bold",
                fontFamily: "Noto Sans Symbols 2"
            }),
            Plot.text(["higher emissions \u2192"], {
                frameAnchor: "bottom-right",
                lineAnchor: "top",
                dy: 15,
                fontWeight: "bold",
                fontFamily: "Noto Sans Symbols 2"
            }),
            Plot.text(["All values are in greenhouse gas emissions per kilogram of food (kg CO₂e / kg food).\n"], {
                className: "chart-note",
                frameAnchor: "bottom-right",
                lineAnchor: "bottom",
                textAnchor: "end",
                lineWidth: 22,
                fontSize: 14,
                fontFamily: "Libre Caslon Text"
            }),
        ]
    });
    
    circleplot.style.overflow = "visible";  
    d3.select(circleplot).select(".chart-note").style("opacity", interactive ? 1 : 0);
    

    // DASHED X-AXIS LINE
    d3.select(circleplot)
        .selectAll("line, path")
        .attr("stroke-dasharray", "0,6")
        .attr("stroke-linecap", "round")
        .attr("stroke-width", 2);

    // TOOLTIP
    const tooltip = d3.select("#tooltip");

    // INTERACTIVITY
    d3.select(circleplot)
        .selectAll("circle")
        .data(food_split_circle)
        .on("pointerenter", function (event, d) {
            if (!interactive) return;
            d3.select(this)
                .attr("fill", color_dict[d.type]);
            renderbarchart(d.entity);
            tooltip
                .style("display", "block")
                .html(`<strong>${d.entity}</strong><br>${d3.format(".1f")(d.TOTAL)} kgCO₂e`);
        })
        .on("pointermove", function (event) {
            if (!interactive) return;
            tooltip
                .style("left", (event.clientX + 15) + "px")
                .style("top", (event.clientY + 15) + "px");
        })
        .on("pointerleave", function () {
            if (!interactive) return;
            d3.select(this)
                .attr("fill", fillFor);
            renderbarchart("ALL");
            tooltip.style("display", "none");
        })
        ;
    document.querySelector("#circleplot").replaceChildren(circleplot);
}

// FUNCTION TO RENDER BOTH PLOTS TOGETHER
let lastBarArgs = ["ALL"];
function renderplots() {
    
    // RENDERING INITIAL STATE OF BAR CHART (AVERAGE OF ALL FOODS)
    renderbarchart("ALL")
    
    // RENDERING CIRCLE PLOT
    rendercircleplot()
}
renderplots()




// SCROLLAMA SETUP
const scroller = scrollama();
scroller
    .setup({ step: ".scrolly-step", offset: 0.5 })
    .onStepEnter(({ element }) => highlight(element.dataset.step))
    .onStepExit(({ index, direction }) => {
        // SCROLLING BACK ABOVE THE FIRST STEP RESETS THE CHART
        if (index === 0 && direction === "up") highlight("hidden", false);
    });

// FILLING BAR CHART FOR A CIRCLE GIVEN THE CURRENT STEP IN THE INTRO SEQUENCE
const typesFor = step => step.split(",").map(s => s.trim());
const fillFor = d =>
  (activeStep === "all" || typesFor(activeStep).includes(d.type))
    ? color_dict[d.type]
    : "white";

// HIGHLIGHTING SPECIFIC CIRCLES GIVEN THE CURRENT STEP IN THE INTRO SEQUENCE
function highlight(step) {
    activeStep = step;
    const wasInteractive = interactive;
    interactive = (step === "interactive");

    if (wasInteractive && !interactive) {
        d3.select("#tooltip").style("display", "none");
    }

    const note = document.querySelector("#circleplot .chart-note");
    if (note) note.style.opacity = interactive ? 1 : 0;

    const circlesOn = !["hidden", "axis-reveal"].includes(step);
    d3.select("#barchart").classed("visible", step !== "hidden");
    d3.select("#circleplot").classed("visible", step !== "hidden");

    d3.select("#circleplot").selectAll("circle")
        .style("pointer-events", circlesOn ? "auto" : "none")
        .transition().duration(tDuration)
        .attr("opacity", circlesOn ? 1 : 0)
        .attr("fill", fillFor);

    if (!interactive || wasInteractive) {
        const types = typesFor(step);
        const isGroup = types.every(t => t in color_dict) && step !== "all";
        if (isGroup) {
            renderbarchart(types.join(","), groupBarData(types), color_dict[types[0]]);
        } else {
            renderbarchart("ALL");
        }
    }
}
highlight("hidden")

// WINDOW RESIZING
let resizeTimer;
let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (window.innerWidth === lastWidth) return;
        lastWidth = window.innerWidth;

        d3.select("#tooltip").style("display", "none");
        rendercircleplot();

        tDuration = 0;
        highlight(activeStep);
        tDuration = 400;

        renderbarchart(...lastBarArgs);
    }, 150);
});