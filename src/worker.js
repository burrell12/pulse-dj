import { analyze, stretch } from "./dsp.js";
onmessage = ({ data: { ch, r, sr } }) => {
  if (r) {
    const out = stretch(ch, r, sr);
    postMessage(
      out,
      out.map((a) => a.buffer),
    );
  } else postMessage(analyze(ch[0], sr));
};
