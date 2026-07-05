export async function GET() {
  try {
    const res = await fetch(
      "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=32.14.01.1008",
      { cache: "no-store" }
    );

    const data = await res.json();

    const lokasi = data.lokasi;
    const cuaca = data.data[0].cuaca[0][0];

    return Response.json({
      lokasi: `${lokasi.desa} - ${lokasi.kecamatan}`,
      waktu: cuaca.local_datetime,
      cuaca: cuaca.weather_desc,
      suhu: cuaca.t,
      kelembaban: cuaca.hu,
    });
  } catch (error) {
    return Response.json({ error: "Gagal ambil data" }, { status: 500 });
  }
}