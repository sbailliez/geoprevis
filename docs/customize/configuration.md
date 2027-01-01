---
title: "Configuration"
---

# Configuration

The configuration is for your computer, not for one project. The file is `~/.config/geoprevis/config.json`. It is optional.

```json
{
  "googleCloudProject": "your-project-id",
  "exportCityImage": false,
  "searchUrl": "https://photon.komoot.io/api"
}
```

| Field                | Environment variable       | Purpose                                                                                                                     |
| -------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `googleApiKey`       | `GEOPREVIS_GOOGLE_API_KEY` | API key of the Google Maps Platform. If it is set, geoprevis does not use the `gcloud` login                                |
| `googleCloudProject` | `GEOPREVIS_GOOGLE_PROJECT` | The Google Cloud project that pays when you use the `gcloud` login                                                          |
| `exportCityImage`    | none                       | `true` puts the Google city in the exported images. Use it only with the permission of Google. Read [the rules](../features/export.md#the-city-in-the-images) first |
| `overpassUrl`        | none                       | The Overpass server that gives the map data of [the open city](../features/open-city.md). The default is `https://overpass-api.de/api/interpreter` |
| `searchUrl` | none | Address of the [place search](#place-search). `false` switches the search off |

An environment variable replaces the value of the file. A field that geoprevis does not know stops the start with a message, so a spelling error cannot pass.

Start the server again after a change.

## Place Search

The editor and the command `place` find a place with [Photon](https://github.com/komoot/photon). Without `searchUrl`, they use the public server of komoot. It permits occasional searches. For more, start your own Photon server and give its address:

```json
{ "searchUrl": "http://localhost:2322/api" }
```

With `false`, geoprevis sends no search. The field in the editor then accepts only a latitude and a longitude. Read [what the search sends](../features/shots-and-cameras.md#what-the-search-sends).

## Keep the File Private

> **Warning:** do not put this file in a repository. It can contain a key.
