import argparse
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--text',required=True);p.add_argument('--style',required=True);p.add_argument('--output',required=True)
    a=p.parse_args()
    import torch, soundfile as sf
    from qwen_tts import Qwen3TTSModel
    device='cuda:0' if torch.cuda.is_available() else 'cpu'
    dtype=torch.bfloat16 if device!='cpu' and torch.cuda.is_bf16_supported() else (torch.float16 if device!='cpu' else torch.float32)
    model=Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign',device_map=device,dtype=dtype,attn_implementation='sdpa')
    wavs,sr=model.generate_voice_design(text=a.text,language='Portuguese',instruct=a.style)
    sf.write(a.output,wavs[0],sr,subtype='PCM_16')
if __name__=='__main__':main()
