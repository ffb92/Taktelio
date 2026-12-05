import test from 'node:test';
import assert from 'node:assert/strict';
import {imageUrl,isManagedImageUrl,IMAGE_SCOPES} from '../shared/images.mjs';

test('only our own storage paths are accepted for display',()=>{
 assert.ok(isManagedImageUrl('https://taktelio.app/storage/v1/object/public/avatars/user/11111111-1111-4111-8111-111111111111.webp'));
 assert.ok(isManagedImageUrl('https://example.com/storage/v1/object/public/avatars/team/22222222-2222-4222-8222-222222222222.webp'));
 assert.equal(isManagedImageUrl('https://evil.example/x.webp'),false);
 assert.equal(isManagedImageUrl('https://example.com/storage/v1/object/public/avatars/user/../../secret.webp'),false);
 assert.equal(isManagedImageUrl('javascript:alert(1)'),false);
 assert.equal(isManagedImageUrl(null),false);
});

test('image URLs carry the version so a changed picture is not served stale',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(imageUrl('https://taktelio.app','user',id,1700000000000),'https://taktelio.app/storage/v1/object/public/avatars/user/'+id+'.webp?v=1700000000000');
 assert.equal(imageUrl('https://taktelio.app/','workspace',id,null),'https://taktelio.app/storage/v1/object/public/avatars/workspace/'+id+'.webp');
 assert.equal(imageUrl('https://taktelio.app','unknown',id,1),null);
 assert.deepEqual(IMAGE_SCOPES,['user','workspace','team']);
});
