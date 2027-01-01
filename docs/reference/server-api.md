---
title: "Server API"
---

# Server API

The server is for the editor. It is not a public interface, and it can change. It listens only on `127.0.0.1`.

| Request                        | Result                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /api/project`             | The project and its `revision`. With the last revision in `If-None-Match`, the answer is 304                                                                                       |
| `PUT /api/project`             | Saves the project. The header `If-Match` must contain the revision that you read. The answer contains the new revision |
| `GET /api/status`              | Source of the city, export folder, permission for city images, server of the place search, and the number of root requests since the start         |
| `POST /api/places` | Finds places. The JSON body contains `text`, `lat` and `lon`. The answer contains `places`, each with `name`, `kind`, `lat` and `lon` |
| `PUT /api/export/<name>`       | Saves one export file. Only the file names of an [export](../features/export.md#files) are permitted                   |
| `GET /v1/3dtiles/…`            | A Google tile. The server adds the credential                                                                          |
| `GET /local-tiles/…`           | A file of the local tileset                                                                                            |
| `GET /cesium/…` and all others | The files of the page                                                                                                  |

```sh
curl http://127.0.0.1:8790/api/status
```

## Errors

An error has the form `{ "error": "text" }`.

| Status   | Cause                                                                          |
| -------- | ------------------------------------------------------------------------------ |
| 400      | The address, the JSON or the file name is not correct                          |
| 401      | There is no valid Google credential                                            |
| 403      | The request comes from a different website, the city image is not permitted, or the place search is off |
| 404, 405 | There is no such file or method                                                |
| 409      | The project changed after you read it                                          |
| 413      | The body is larger than 20 MB                                                  |
| 415, 422 | The type or the content is not correct                                         |
| 428      | The `If-Match` header is missing                                               |
| 429      | A different search is active, or the search service refuses more searches |
| 502      | The request to Google or to the search service failed |
| 504 | The search service did not answer in 10 seconds |

## Protection

- The server accepts only the host names `127.0.0.1` and `localhost` with its own port.
- It refuses requests from a different website. A page on the internet thus cannot read or change your project through your browser.
- The server sends a place search only after a `POST` with JSON. A browser does not permit that for a different website.
- There is no password. Each program on your computer can use the server.
