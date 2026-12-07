import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";


// dotted line at top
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


// importing data for charts
const food_split = await d3.json("food-split-cleaned.json");

// cleaning data for bar chart
const food_split_bar = Object.keys(food_split[0])
    .filter(c => c !== "entity" && c !== "type" && c !== "TOTAL")
    .flatMap(segment =>
      food_split.map(d => ({ entity: d.entity, segment, emissions: d[segment] }))
    );

// cleaning data for circle plot
const food_split_circle = food_split
    .filter(d => d.type != null);

// importing color mapping data
const color_dict = await d3.json("color-dict.json");

// caluclating averages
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

// bar chart
function renderbarchart(hover_entity, data=null, fill='white') {
    const selected_split = data ?? food_split_bar.filter(d => d.entity === hover_entity);

    const width = document.documentElement.clientWidth * 0.8;
    const height = 100;
    const total = d3.sum(selected_split, d => d.emissions);
    const marginleft = 20
    const marginright = 20
    const margintop = 10
    const marginbottom = 30;
    const fontsize = 14;

    // for spacing out bar segments
    const minpx = 28;
    const minvalue = (minpx / width) * total;
    const inset = 10

    const bars = selected_split.map(d => ({
      ...d,
      display: Math.max(d.emissions, minvalue)
    }));

    // for handling bar segment label overlap 
    const rowheight = 35;
    const labelgap = 6;
    const totaldisplay = d3.sum(bars, d => d.display);
    const pxperunit = (width - marginleft - marginright) / totaldisplay;

    let cum = 0;
    let prevlane = 0;
    let cascading = false;
    const laneranges = [];
    const labels = bars
        .filter(d => d.display > 0)
        .map((d,i) => {
            const startpx = marginleft + cum * pxperunit + inset;
            const x1 = cum;
            cum += d.display;   
            
            const align = i < 2 ? "start" : "end";
            const textwidth = d.segment.length * fontsize * 0.4;
            const left = align === "start" ? startpx : startpx - textwidth;
            const right = align === "start" ? startpx + textwidth : startpx;
            
            const minlane = cascading ? prevlane + 1 : 0;

            let lane = laneranges.findIndex((ranges, idx) =>
                idx >= minlane &&
                ranges.every(([l, r]) => right + labelgap <= l || left >= r + labelgap)
            );
            if (lane === -1) lane = Math.max(laneranges.length, minlane);
                (laneranges[lane] ??= []).push([left, right]); 
            
            if (i >= 2 && lane > 0) cascading = true;
                prevlane = lane;

            return { ...d, x1, startpx, lane, align };
      });

    const lanes = [...new Set(labels.map(d => d.lane))];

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
                text: () => "\u{1F80A}",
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
                        dy: 8 + lane * rowheight,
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

// circle plot
function rendercircleplot() {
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
            Plot.text(["\u{1F808} lower emissions"], {
                frameAnchor: "bottom-left",
                lineAnchor: "top",
                dy: 15,
                fontWeight: "bold",
                fontFamily: "Libre Caslon Text"
            }),
            Plot.text(["higher emissions \u{1F80A}"], {
                frameAnchor: "bottom-right",
                lineAnchor: "top",
                dy: 15,
                fontWeight: "bold",
                fontFamily: "Libre Caslon Text"
            })
        ]
    });

    circleplot.style.overflow = "visible";   

    // dashed x-axis line
    d3.select(circleplot)
        .selectAll("line, path")
        .attr("stroke-dasharray", "0,6")
        .attr("stroke-linecap", "round")
        .attr("stroke-width", 2);

    // tooltip
    const tooltip = d3.select("#tooltip");

    // interactivity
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
            d3.select(this)
                .attr("fill", fillFor);
            renderbarchart("ALL");
            tooltip.style("display", "none");
        })
        ;
    document.querySelector("#circleplot").replaceChildren(circleplot);
}

function renderplots() {
    // initial/neutral state of bar chart (average of all foods)
    renderbarchart("ALL")
    
    // rendering circle plot
    rendercircleplot()

}
renderplots()

// SCROLLAMA
let activeStep = "none";
let interactive = false;

// fill for a circle given the current step
const typesFor = step => step.split(",").map(s => s.trim());

const fillFor = d =>
  (activeStep === "all" || typesFor(activeStep).includes(d.type))
    ? color_dict[d.type]
    : "white";
    
function highlight(step) {
    activeStep = step;
    const wasInteractive = interactive;
    if (wasInteractive && !interactive) {
        d3.select("#tooltip").style("display", "none");
        renderbarchart("ALL");
    }
    interactive = (step === "interactive")

    const circlesOn = !["hidden", "axis-reveal"].includes(step);
    d3.select("#barchart").classed("visible", step !== "hidden");
    d3.select("#circleplot").classed("visible", step !== "hidden");

    let tDuration = 400;
    d3.select("#circleplot").selectAll("circle")
        .style("pointer-events", circlesOn ? "auto" : "none")
        .transition().duration(tDuration)
        .attr("opacity", circlesOn ? 1 : 0)
        .attr("fill", fillFor);

    const neutralSteps = ["axis-reveal", "circle-reveal", "all", "explore", "none"];
    if (!interactive) {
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

const scroller = scrollama();
scroller
  .setup({ step: ".scrolly-step", offset: 0.5 })
  .onStepEnter(({ element }) => highlight(element.dataset.step))
  .onStepExit(({ index, direction }) => {
    // scrolling back above the first step resets the chart
    if (index === 0 && direction === "up") highlight("hidden", false);
  });


let resizeTimer;
let lastWidth = window.innerWidth;

window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    // phones fire resize when the address bar hides on scroll; ignore height-only changes
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;

    d3.select("#tooltip").style("display", "none");
    rendercircleplot();                 // new circles start at default opacity and fill
    renderbarchart();

    tDuration = 0;                      // reapply the current state with no fade
    highlight(activeStep, interactive);
    tDuration = 400;

    if (interactive) renderbarchart("ALL");   // highlight skips the bar while interactive
  }, 150);
});