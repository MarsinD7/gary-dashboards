import test from "node:test";
import assert from "node:assert/strict";
import {createCipheriv,randomBytes} from "node:crypto";
import {decodeJournal} from "./journal.mjs";

const image = Buffer.from("RIFF1234WEBPfixture");
const key = randomBytes(32);
const data = {meta:{},ideas:[],stories:[],artworks:[{id:"sample"}]};

function archive(sizes = [image.length,image.length]) {
  const json=Buffer.from(JSON.stringify({format:"journal-1",data,sizes}));
  const header=Buffer.alloc(4);
  header.writeUInt32LE(json.length);
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,iv);
  const bytes=Buffer.concat([cipher.update(Buffer.concat([header,json,image,image])),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]);
}

test("only valid numeric journal slots return WebP bytes",()=>{
  const journal=decodeJournal(archive(),key.toString("hex"));
  assert.deepEqual(journal.data,data);
  assert.deepEqual(journal.image(0),image);
  assert.deepEqual(journal.image(1),image);
  for(const bad of [-1,2,1.5,"0","../journal.enc",undefined])assert.equal(journal.image(bad),null);
});

test("an incomplete or corrupted private collection never becomes ready",()=>{
  const wrongSize=archive([image.length,image.length-1]);
  const broken=archive();
  broken[broken.length-1]^=1;
  for(const invalid of [archive([]),wrongSize,broken,Buffer.alloc(0)]) {
    assert.throws(()=>decodeJournal(invalid,key.toString("hex")));
  }
  assert.throws(()=>decodeJournal(archive(),""));
});
