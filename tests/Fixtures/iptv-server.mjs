// A stand-in for playlist and channel servers, used by the Tv tests. Prints its
// port once it is listening.
import { createServer } from 'node:http';
import process from 'node:process';

const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nlow/index.m3u8\n';
const media =
    '#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXTINF:4,\nseg-1.ts\n';

createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const send = (type, body, status = 200) => {
        response.writeHead(status, { 'Content-Type': type });
        response.end(body);
    };

    switch (pathname) {
        case '/list.m3u':
            return send(
                'audio/x-mpegurl',
                `#EXTM3U\n#EXTINF:-1 tvg-id="One.uk@SD" group-title="News",One (720p)\nhttp://${request.headers.host}/live/master.m3u8\n#EXTINF:-1 tvg-id="Two.fr",Two\nhttp://${request.headers.host}/live/low/seg-1.ts\n`,
            );
        case '/shorter.m3u':
            return send(
                'audio/x-mpegurl',
                `#EXTM3U\n#EXTINF:-1 tvg-id="New.uk",New\nhttp://${request.headers.host}/new.m3u8\n#EXTINF:-1 tvg-id="Two.fr",Two\nhttp://${request.headers.host}/moved.ts\n`,
            );
        case '/empty.m3u':
            return send('text/html', '<h1>Not a playlist</h1>');
        case '/live/master.m3u8':
            return send('application/vnd.apple.mpegurl', master);
        case '/live/low/index.m3u8':
            return send('application/vnd.apple.mpegurl', media);
        case '/live/low/seg-1.ts':
            return send('video/mp2t', `video for ${request.headers['user-agent']} from ${request.headers.referer}`);
        case '/moved':
            response.writeHead(302, { Location: '/live/master.m3u8' });

            return response.end();
        case '/page':
            return send('text/html', '<script>alert(1)</script>');
        default:
            return send('text/plain', 'gone', 404);
    }
}).listen(0, '127.0.0.1', function () {
    process.stdout.write(`${this.address().port}\n`);
});
