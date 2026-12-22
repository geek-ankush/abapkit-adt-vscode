const token = "C%C2%87u%C2%84C%C2%83%C2%84%C2%89C%C2%83xu%C2%88uHC%C2%87u%C2%84C%C2%8E%C2%89%7Dsu%7Fs%C2%87%C2%83s%C2%86%C2%84%C2%88s%C2%83HC%C2%87%C2%86%C2%8AxC%C2%87u%C2%84C%C2%8E%C2%89%7Dsu%7Fs%C2%87%C2%83s%C2%86%C2%84%C2%88s%C2%83HCDDDEC77gu%C2%80y%C2%87c%C2%86xy%C2%86%C2%8777s%5D%C2%88y%C2%81%C2%8777gu%C2%80y%C2%87c%C2%86xy%C2%86%5D%C2%88y%C2%81%C2%8777ni%5DsU_sgcsfdhscH77DDDE77ni%5DsU_sgcsfdhscH";
const enc = decodeURIComponent(token);
const dec = [...enc].map((c) => String.fromCharCode(c.charCodeAt(0) - 20)).join("");
console.log("DECODED:", dec);
const reenc = encodeURIComponent([...dec].map((c) => String.fromCharCode(c.charCodeAt(0) + 20)).join(""));
console.log("MATCH:", reenc === token);
