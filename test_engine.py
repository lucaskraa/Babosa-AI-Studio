import tempfile, unittest, shutil
from pathlib import Path
import engine, server

class Tests(unittest.TestCase):
    def test_presets(self):
        for h,w,n,_ in engine.PRESETS.values():
            self.assertEqual(h%32,0); self.assertEqual(w%32,0); self.assertEqual((n-1)%8,0)
    def test_validation(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):
                server.validate({'preset':'light','format':'vertical','scenes':[]},Path(d))
    @unittest.skipUnless(shutil.which('ffmpeg'),'FFmpeg required')
    def test_episode(self):
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)
            clip=folder/'input.mp4'
            engine.ff('-f','lavfi','-i','color=c=green:s=160x90:r=24','-t','1','-c:v','libx264','-pix_fmt','yuv420p',clip)
            scene={'prompt':'','speech':'','voice':'','style':'','seconds':1,'seed':2,'clip':str(clip)}
            target=engine.render({'preset':'light','format':'horizontal','scenes':[scene,scene]},folder,lambda *x:None,lambda:False)
            self.assertGreater(target.stat().st_size,1000)

if __name__=='__main__':unittest.main()
